import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import * as fs from 'fs';
import * as path from 'path';
import { PassThrough } from 'stream';

import type {
  ReportBarChart,
  ReportBarSeries,
  ReportChart,
  ReportFormat,
  ReportPayload,
  ReportKpi,
  ReportPieChart,
  ReportPieDatum,
  ReportTable,
} from './export.types';

const HEADER_BG = 'FF1E3A8A';
const HEADER_BG_PDF = '#1e3a8a';
const ACCENT_BG_PDF = '#2563eb';
const STRIPE_BG_PDF = '#f8fafc';
const BORDER_PDF = '#e5e7eb';

/** Company branding stamped at the top of every exported PDF page. */
const COMPANY_NAME = 'PREMIER SEALING PRODUCTS';

/** Pie colours mirroring the dashboard/inventory Recharts charts. */
const PIE_PALETTE = [
  '#3b82f6',
  '#f97316',
  '#22c55e',
  '#a855f7',
  '#eab308',
  '#ec4899',
  '#14b8a6',
  '#6366f1',
  '#84cc16',
  '#f43f5e',
];

/** Colour palette shared by bar and pie charts. */
const CHART_PALETTE = [
  '#2563eb',
  '#f97316',
  '#10b981',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
  '#eab308',
  '#ec4899',
  '#0ea5e9',
  '#84cc16',
];

const NICE_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/**
 * The whole report is laid out on a single sheet over this fixed grid of narrow
 * columns. Each section (KPI block, every table, every chart) is merged across
 * a slice of the grid, so sections with different column counts and the chart
 * images still share one continuous page instead of hiding behind sheet tabs.
 */
const EXCEL_GRID_COLUMNS = 32;
const EXCEL_GRID_COLUMN_WIDTH = 3.3;
/** Excel renders a 3.3-character column as floor(3.3 * 7 + 5) = 28 pixels. */
const EXCEL_GRID_COLUMN_PX = 28;
/** Default Excel row height used to size the chart image anchors. */
const EXCEL_ROW_PX = 20;
const EXCEL_HEADER_FILL = {
  type: 'pattern' as const,
  pattern: 'solid' as const,
  fgColor: { argb: HEADER_BG },
};
const EXCEL_STRIPE_FILL = {
  type: 'pattern' as const,
  pattern: 'solid' as const,
  fgColor: { argb: 'FFF8FAFC' },
};

interface ExcelCellStyle {
  font?: any;
  fill?: any;
  alignment?: any;
  border?: boolean;
  numFmt?: string;
}

/** Round a value up to a "nice" axis maximum so gridlines land on readable numbers. */
function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const base = Math.pow(10, exponent);
  const fraction = value / base;
  for (const step of NICE_STEPS) {
    if (fraction <= step + 1e-9) return step * base;
  }
  return 10 * base;
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

/** Compact axis labels: 1_500 -> "1.5k", 2_000_000 -> "2M". */
function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${trimNumber(value / 1_000_000)}M`;
  if (abs >= 1_000) return `${trimNumber(value / 1_000)}k`;
  if (abs >= 10) return String(Math.round(value));
  if (abs >= 1) return trimNumber(Math.round(value * 10) / 10);
  return trimNumber(Math.round(value * 100) / 100);
}

/** Strip characters the built-in PDF fonts cannot render. */
function pdfSafe(value: any): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\u2022/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u20b9/g, 'Rs.')
    .replace(/[^\t\n\r\x20-\x7E\u00A0-\u00FF]/g, '');
}

/** Human-friendly display of a cell value (used by PDF, mirrors Excel keep-as-value). */
function displayValue(value: any): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
  }
  if (value instanceof Date) return value.toLocaleString();
  return String(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

@Injectable()
export class ExportService {
  async render(report: ReportPayload, format: ReportFormat): Promise<Buffer> {
    if (format === 'pdf') {
      return this.generatePDF(report);
    }
    return this.generateExcel(report);
  }

  buildFilename(base: string, format: ReportFormat): string {
    const slug =
      (base || 'report')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'report';
    const stamp = new Date().toISOString().slice(0, 10);
    return `${slug}-${stamp}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
  }

  // ---------------------------------------------------------------------------
  // Excel
  // ---------------------------------------------------------------------------
  private async generateExcel(report: ReportPayload): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Rubber MES';
    workbook.created = new Date();

    // Everything the page shows - KPI cards, every table and every chart - is
    // written to one sheet in page order, so opening the file shows the whole
    // report instead of a cover page plus tabs further down.
    const sheet = workbook.addWorksheet(this.excelSheetName(report.title), {
      views: [{ showGridLines: false }],
      properties: { tabColor: { argb: HEADER_BG } },
    });

    await this.buildExcelReportSheet(workbook, sheet, report);

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer as ArrayBuffer);
  }

  private excelSheetName(title: string): string {
    const sanitized = (title || 'Report').replace(/[\\/*?:[\]]/g, ' ').trim() || 'Report';
    return sanitized.slice(0, 31);
  }

  /** Write a value into a (possibly merged) run of grid cells and style them. */
  private writeExcelCell(
    sheet: ExcelJS.Worksheet,
    row: number,
    fromColumn: number,
    toColumn: number,
    value: any,
    style: ExcelCellStyle = {}
  ) {
    for (let column = fromColumn; column <= toColumn; column += 1) {
      const cell = sheet.getCell(row, column);
      if (style.font) cell.font = style.font;
      if (style.fill) cell.fill = style.fill;
      if (style.alignment) cell.alignment = style.alignment;
      if (style.border) cell.border = this.thinBorder();
    }
    if (toColumn > fromColumn) {
      sheet.mergeCells(row, fromColumn, row, toColumn);
    }
    const anchor = sheet.getCell(row, fromColumn);
    anchor.value = value === undefined ? null : value;
    if (style.numFmt) anchor.numFmt = style.numFmt;
  }

  /**
   * Convert relative column weights into merged spans over the fixed grid: each
   * column gets its proportional share, but never less than the width its
   * longest value needs, and the row is stretched to fill the grid exactly.
   */
  private excelColumnSpans(weights: number[], longest: number[]): number[] {
    const grid = EXCEL_GRID_COLUMNS;
    const total = weights.reduce((sum, weight) => sum + weight, 0) || weights.length;
    const required = longest.map((length) => clamp(Math.ceil(length * 0.3), 1, 10));
    const spans = weights.map((weight, index) =>
      Math.max(required[index], Math.max(1, Math.round((weight / total) * grid)))
    );

    let used = spans.reduce((sum, span) => sum + span, 0);

    // Give back the width taken by rounding, starting with the most generous
    // columns, so the table never runs past the header band above it.
    while (used > grid) {
      let target = -1;
      for (let index = 0; index < spans.length; index += 1) {
        const slack = spans[index] - required[index];
        if (slack > 0 && (target === -1 || slack > spans[target] - required[target])) {
          target = index;
        }
      }
      if (target === -1) break;
      spans[target] -= 1;
      used -= 1;
    }

    if (used < grid) {
      let widest = 0;
      weights.forEach((weight, index) => {
        if (weight > weights[widest]) widest = index;
      });
      spans[widest] += grid - used;
    }

    return spans;
  }

  private async buildExcelReportSheet(
    workbook: ExcelJS.Workbook,
    sheet: ExcelJS.Worksheet,
    report: ReportPayload
  ) {
    for (let column = 1; column <= EXCEL_GRID_COLUMNS; column += 1) {
      sheet.getColumn(column).width = EXCEL_GRID_COLUMN_WIDTH;
    }

    let row = 1;

    this.writeExcelCell(sheet, row, 1, EXCEL_GRID_COLUMNS, report.title, {
      font: { bold: true, size: 16, color: { argb: 'FFFFFFFF' } },
      fill: EXCEL_HEADER_FILL,
      alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
    });
    sheet.getRow(row).height = 32;
    row += 1;

    if (report.subtitle) {
      this.writeExcelCell(sheet, row, 1, EXCEL_GRID_COLUMNS, report.subtitle, {
        font: { italic: true, size: 11, color: { argb: 'FF6B7280' } },
        alignment: { vertical: 'middle', indent: 1 },
      });
      sheet.getRow(row).height = 20;
      row += 1;
    }

    row += 1;

    this.writeExcelCell(sheet, row, 1, 6, 'Generated On', {
      font: { bold: true, color: { argb: 'FF374151' } },
      alignment: { vertical: 'middle', indent: 1 },
    });
    this.writeExcelCell(sheet, row, 7, 24, new Date().toLocaleString(), {
      alignment: { vertical: 'middle' },
    });
    row += 1;

    this.writeExcelCell(sheet, row, 1, 6, 'Filters', {
      font: { bold: true, color: { argb: 'FF374151' } },
      alignment: { vertical: 'middle', indent: 1 },
    });
    this.writeExcelCell(
      sheet,
      row,
      7,
      EXCEL_GRID_COLUMNS,
      report.filters && report.filters.length > 0 ? report.filters.join('   |   ') : 'None',
      { alignment: { vertical: 'middle' } }
    );
    row += 2;

    row = this.writeExcelKpis(sheet, report.kpis, row);

    for (const table of report.tables ?? []) {
      row = this.writeExcelTableSection(sheet, table, row);
    }

    row = await this.writeExcelChartsSection(workbook, sheet, report, row);

    sheet.pageSetup = {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.6,
        bottom: 0.6,
        header: 0.2,
        footer: 0.2,
      },
    };
    sheet.headerFooter = {
      oddFooter: `&L${this.excelFooterText(report.title)}&RPage &P of &N`,
    };
  }

  private writeExcelKpis(
    sheet: ExcelJS.Worksheet,
    kpis: ReportPayload['kpis'],
    startRow: number
  ): number {
    const items = kpis ?? [];
    if (items.length === 0) return startRow;

    const grid = EXCEL_GRID_COLUMNS;
    const labelSpan = 24;
    let row = startRow;

    this.writeExcelCell(sheet, row, 1, grid, 'Key Metrics', {
      font: { bold: true, size: 12, color: { argb: HEADER_BG } },
      alignment: { vertical: 'middle', indent: 1 },
    });
    sheet.getRow(row).height = 22;
    row += 1;

    sheet.getRow(row).height = 22;
    this.writeExcelCell(sheet, row, 1, labelSpan, 'Metric', {
      font: { bold: true, color: { argb: 'FFFFFFFF' } },
      fill: EXCEL_HEADER_FILL,
      alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
      border: true,
    });
    this.writeExcelCell(sheet, row, labelSpan + 1, grid, 'Value', {
      font: { bold: true, color: { argb: 'FFFFFFFF' } },
      fill: EXCEL_HEADER_FILL,
      alignment: { vertical: 'middle', horizontal: 'right' },
      border: true,
    });
    row += 1;

    items.forEach((kpi, index) => {
      sheet.getRow(row).height = 18;
      const fill = index % 2 === 1 ? EXCEL_STRIPE_FILL : undefined;
      this.writeExcelCell(sheet, row, 1, labelSpan, kpi.label, {
        font: { color: { argb: 'FF374151' } },
        fill,
        alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
        border: true,
      });
      this.writeExcelCell(sheet, row, labelSpan + 1, grid, kpi.value, {
        font: { bold: true, color: { argb: 'FF111827' } },
        fill,
        alignment: { vertical: 'middle', horizontal: 'right' },
        border: true,
        numFmt:
          typeof kpi.value === 'number' && Number.isFinite(kpi.value)
            ? Number.isInteger(kpi.value)
              ? '#,##0'
              : '#,##0.###'
            : undefined,
      });
      row += 1;
    });

    return row + 1;
  }

  /** Title, note, header row and every row of one page table. */
  private writeExcelTableSection(
    sheet: ExcelJS.Worksheet,
    table: ReportTable,
    startRow: number
  ): number {
    const cols = table.columns ?? [];
    if (cols.length === 0) return startRow;

    const grid = EXCEL_GRID_COLUMNS;
    const rows = table.rows ?? [];
    let row = startRow + 1;

    this.writeExcelCell(sheet, row, 1, grid, table.title, {
      font: { bold: true, size: 12, color: { argb: HEADER_BG } },
      alignment: { vertical: 'middle', indent: 1 },
    });
    sheet.getRow(row).height = 22;
    row += 1;

    if (table.note) {
      this.writeExcelCell(sheet, row, 1, grid, table.note, {
        font: { italic: true, size: 10, color: { argb: 'FF6B7280' } },
        alignment: { vertical: 'middle', indent: 1 },
      });
      sheet.getRow(row).height = 18;
      row += 1;
    }

    const weights = cols.map((col) => (col.width && col.width > 0 ? col.width : 1));
    const longest = cols.map((col) =>
      rows.reduce(
        (widest, dataRow) => Math.max(widest, displayValue(dataRow[col.key]).length),
        String(col.header).length
      )
    );
    const spans = this.excelColumnSpans(weights, longest);
    const starts: number[] = [];
    let cursor = 1;
    spans.forEach((span) => {
      starts.push(cursor);
      cursor += span;
    });

    sheet.getRow(row).height = 22;
    cols.forEach((col, index) => {
      const align = col.align ?? 'left';
      this.writeExcelCell(
        sheet,
        row,
        starts[index],
        starts[index] + spans[index] - 1,
        col.header,
        {
          font: { bold: true, color: { argb: 'FFFFFFFF' } },
          fill: EXCEL_HEADER_FILL,
          alignment: {
            horizontal: align,
            vertical: 'middle',
            indent: align === 'left' ? 1 : 0,
          },
          border: true,
        }
      );
    });
    row += 1;

    if (rows.length === 0) {
      this.writeExcelCell(sheet, row, 1, grid, 'No records for the current selection.', {
        font: { italic: true, size: 10, color: { argb: 'FF9CA3AF' } },
        alignment: { vertical: 'middle', indent: 1 },
      });
      return row + 1;
    }

    rows.forEach((dataRow, rowIndex) => {
      const striped = rowIndex % 2 === 1;
      const fill = striped ? EXCEL_STRIPE_FILL : undefined;

      // Taller rows when a value has to wrap inside its merged span.
      let lines = 1;
      cols.forEach((col, index) => {
        const capacity = Math.max(spans[index] * EXCEL_GRID_COLUMN_WIDTH - 1, 4);
        const text = displayValue(dataRow[col.key]);
        lines = Math.max(lines, Math.ceil((text.length || 1) / capacity));
      });
      sheet.getRow(row).height = Math.min(18 * lines, 72);

      cols.forEach((col, index) => {
        const raw = dataRow[col.key];
        const align = col.align ?? 'left';
        this.writeExcelCell(
          sheet,
          row,
          starts[index],
          starts[index] + spans[index] - 1,
          raw,
          {
            alignment: {
              horizontal: align,
              vertical: 'middle',
              indent: align === 'left' ? 1 : 0,
              wrapText: true,
            },
            border: true,
            fill,
            numFmt:
              typeof raw === 'number' && Number.isFinite(raw)
                ? Number.isInteger(raw)
                  ? '#,##0'
                  : '#,##0.###'
                : undefined,
          }
        );
      });
      row += 1;
    });

    return row;
  }

  private async writeExcelChartsSection(
    workbook: ExcelJS.Workbook,
    sheet: ExcelJS.Worksheet,
    report: ReportPayload,
    startRow: number
  ): Promise<number> {
    const charts = report.charts ?? [];
    if (charts.length === 0) return startRow;

    const grid = EXCEL_GRID_COLUMNS;
    const fullWidthPx = grid * EXCEL_GRID_COLUMN_PX;
    const halfWidthPx = Math.floor(fullWidthPx / 2);
    let row = startRow + 1;

    this.writeExcelCell(sheet, row, 1, grid, 'Charts & Graphs', {
      font: { bold: true, size: 12, color: { argb: HEADER_BG } },
      alignment: { vertical: 'middle', indent: 1 },
    });
    sheet.getRow(row).height = 22;
    row += 1;

    const barCharts = charts.filter(
      (chart): chart is ReportBarChart => chart.type === 'bar'
    );
    const pieCharts = charts.filter(
      (chart): chart is ReportPieChart => chart.type === 'pie'
    );

    for (const chart of barCharts) {
      row = await this.writeExcelChartBlock(
        workbook,
        sheet,
        chart,
        row,
        1,
        grid,
        fullWidthPx
      );
    }

    const pieColumns = grid / 2;
    for (let index = 0; index < pieCharts.length; index += 2) {
      const left = await this.writeExcelChartBlock(
        workbook,
        sheet,
        pieCharts[index],
        row,
        1,
        pieColumns,
        halfWidthPx
      );
      let right = left;
      if (pieCharts[index + 1]) {
        right = await this.writeExcelChartBlock(
          workbook,
          sheet,
          pieCharts[index + 1],
          row,
          1 + pieColumns,
          pieColumns,
          halfWidthPx
        );
      }
      row = Math.max(left, right);
    }

    return row;
  }

  /** Heading, note and rendered image of one chart; returns the next free row. */
  private async writeExcelChartBlock(
    workbook: ExcelJS.Workbook,
    sheet: ExcelJS.Worksheet,
    chart: ReportChart,
    startRow: number,
    startColumn: number,
    spanColumns: number,
    widthPx: number
  ): Promise<number> {
    const heightPx = 300;
    const imageRows = Math.ceil(heightPx / EXCEL_ROW_PX);
    const lastColumn = startColumn + spanColumns - 1;
    let row = startRow;

    this.writeExcelCell(sheet, row, startColumn, lastColumn, chart.title, {
      font: { bold: true, size: 11, color: { argb: 'FF1E3A8A' } },
      alignment: { vertical: 'middle', indent: 1 },
    });
    sheet.getRow(row).height = 20;
    row += 1;

    if (chart.note) {
      this.writeExcelCell(sheet, row, startColumn, lastColumn, chart.note, {
        font: { italic: true, size: 9, color: { argb: 'FF6B7280' } },
        alignment: { vertical: 'middle', indent: 1 },
      });
      sheet.getRow(row).height = 16;
      row += 1;
    }

    const hasData =
      chart.type === 'bar'
        ? chart.categories.length > 0 &&
          chart.series.some((series) => series.values.some((value) => Number.isFinite(value)))
        : (chart.data ?? []).some((datum) => Number.isFinite(datum.value) && datum.value > 0);

    if (!hasData) {
      this.writeExcelCell(
        sheet,
        row,
        startColumn,
        lastColumn,
        'No data available for the current selection.',
        {
          font: { italic: true, size: 9, color: { argb: 'FF9CA3AF' } },
          alignment: { vertical: 'middle', indent: 1 },
        }
      );
      return row + 2;
    }

    const png = await this.renderExcelChart(chart, widthPx, heightPx);
    if (!png) return row + 2;

    // Fixed 20px rows make the two-cell anchor land exactly on the rendered
    // image size. `ext`/oneCellAnchor anchors cannot carry editAs and make
    // Excel report "Repaired Records: Drawing", so tl/br is used instead.
    for (let imageRow = row; imageRow < row + imageRows; imageRow += 1) {
      sheet.getRow(imageRow).height = EXCEL_ROW_PX;
    }
    const imageId = workbook.addImage({ buffer: png as any, extension: 'png' });
    sheet.addImage(imageId, {
      tl: { col: startColumn - 1, row: row - 1 },
      br: { col: startColumn - 1 + spanColumns, row: row - 1 + imageRows },
      editAs: 'absolute',
    } as any);

    return row + imageRows + 1;
  }

  /** Escape "&" so a title is not read as an Excel header/footer code. */
  private excelFooterText(value: string): string {
    return (value || '').replace(/&/g, '&&');
  }

  private thinBorder(): Partial<ExcelJS.Borders> {
    const side = { style: 'thin' as const, color: { argb: 'FFD1D5DB' } };
    return { top: side, left: side, bottom: side, right: side };
  }

  // ---------------------------------------------------------------------------
  // Excel charts
  // ---------------------------------------------------------------------------
  private chartCanvases = new Map<string, any>();

  private chartCanvas(width: number, height: number) {
    const key = `${width}x${height}`;
    const cached = this.chartCanvases.get(key);
    if (cached) return cached;

    // Loaded lazily so a missing native `canvas` binary cannot break the API.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ChartJSNodeCanvas } = require('chartjs-node-canvas');
    const canvas = new ChartJSNodeCanvas({
      width,
      height,
      backgroundColour: '#ffffff',
    });
    this.chartCanvases.set(key, canvas);
    return canvas;
  }

  /** Render a bar/pie chart to PNG. Returns null when rendering is unavailable. */
  private async renderExcelChart(
    chart: ReportChart,
    width: number,
    height: number
  ): Promise<Buffer | null> {
    try {
      const canvas = this.chartCanvas(width, height);
      const config =
        chart.type === 'bar' ? this.excelBarConfig(chart) : this.excelPieConfig(chart);
      const rendered = await canvas.renderToBuffer(config);
      return Buffer.isBuffer(rendered) ? rendered : Buffer.from(rendered);
    } catch {
      // Charts are best-effort: the data table below each chart is kept.
      return null;
    }
  }

  private excelChartPlugins() {
    return {
      legend: {
        position: 'bottom' as const,
        labels: {
          color: '#334155',
          boxWidth: 12,
          boxHeight: 12,
          font: { size: 11 },
          padding: 12,
        },
      },
      tooltip: { enabled: false },
    };
  }

  private excelBarConfig(chart: ReportBarChart) {
    const datasets = chart.series.map((series, index) => ({
      label: series.name,
      data: chart.categories.map((_, ci) => series.values[ci] ?? 0),
      backgroundColor: series.color ?? CHART_PALETTE[index % CHART_PALETTE.length],
      borderRadius: 4,
      maxBarThickness: 42,
    }));

    return {
      type: 'bar',
      data: { labels: chart.categories, datasets },
      options: {
        responsive: false,
        animation: false,
        layout: { padding: { top: 8, right: 12, bottom: 0, left: 0 } },
        plugins: this.excelChartPlugins(),
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#64748b', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: '#eef2f7' },
            ticks: { color: '#64748b', font: { size: 11 }, precision: 0 },
          },
        },
      },
    };
  }

  private excelPieConfig(chart: ReportPieChart) {
    const data = (chart.data ?? []).filter(
      (datum) => Number.isFinite(datum.value) && datum.value > 0
    );

    return {
      type: 'pie',
      data: {
        labels: data.map((datum) => datum.label),
        datasets: [
          {
            data: data.map((datum) => datum.value),
            backgroundColor: data.map((datum, index) =>
              this.pieColor(datum, index)
            ),
            borderColor: '#ffffff',
            borderWidth: 1,
          },
        ],
      },
      options: {
        responsive: false,
        animation: false,
        layout: { padding: 6 },
        plugins: this.excelChartPlugins(),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // PDF
  // ---------------------------------------------------------------------------
  private logoBuffer: Buffer | null | undefined;

  /**
   * Load the company logo once and cache it. Several candidate paths are tried
   * so the logo is found whether the API runs from `api/`, the project root or
   * the compiled `dist/` tree. Returns null when no logo file is available.
   */
  private getLogoBuffer(): Buffer | null {
    if (this.logoBuffer !== undefined) return this.logoBuffer;

    const candidates = [
      path.join(process.cwd(), 'assets', 'logo.jpeg'),
      path.join(__dirname, '..', '..', 'assets', 'logo.jpeg'),
      path.join(__dirname, '..', 'assets', 'logo.jpeg'),
      path.join(process.cwd(), 'logo.jpeg'),
      path.join(__dirname, '..', '..', '..', 'logo.jpeg'),
    ];

    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) {
          this.logoBuffer = fs.readFileSync(candidate);
          return this.logoBuffer;
        }
      } catch {
        // Try the next candidate location.
      }
    }

    this.logoBuffer = null;
    return this.logoBuffer;
  }

  /**
   * Draw the logo (top-left) and company name (top-centre) used as the header
   * of every PDF page. Returns the y coordinate just below the brand strip.
   */
  private drawPdfBrandHeader(
    doc: PDFKit.PDFDocument,
    left: number,
    contentWidth: number,
    y: number
  ): number {
    const logoHeight = 40;
    const logo = this.getLogoBuffer();
    if (logo) {
      try {
        doc.image(logo, left, y, { height: logoHeight });
      } catch {
        // A malformed logo must never break the export.
      }
    }

    doc
      .fillColor(HEADER_BG_PDF)
      .font('Helvetica-Bold')
      .fontSize(18)
      .text(COMPANY_NAME, left, y + 10, {
        width: contentWidth,
        align: 'center',
        lineBreak: false,
      });

    const lineY = y + logoHeight + 6;
    doc
      .moveTo(left, lineY)
      .lineTo(left + contentWidth, lineY)
      .lineWidth(1)
      .strokeColor(HEADER_BG_PDF)
      .stroke();

    return lineY + 8;
  }

  private async generatePDF(report: ReportPayload): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 36,
        bufferPages: true,
      });

      const chunks: Buffer[] = [];
      const stream = new PassThrough();
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
      doc.pipe(stream);

      try {
        this.renderPdfBody(doc, report);
        this.renderPdfFooters(doc, report);
      } catch (error) {
        reject(error);
        return;
      }

      doc.end();
    });
  }

  private renderPdfBody(doc: PDFKit.PDFDocument, report: ReportPayload) {
    const left = doc.page.margins.left;
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const pageBottom = doc.page.height - doc.page.margins.bottom - 24;

    let y = doc.page.margins.top;

    // Brand strip (logo + company name) at the top of the first page.
    y = this.drawPdfBrandHeader(doc, left, contentWidth, y);

    // Header band
    const headerHeight = 66;
    doc.rect(left, y, contentWidth, headerHeight).fill(HEADER_BG_PDF);
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text(pdfSafe(report.title), left + 18, y + 14, {
        width: contentWidth - 36,
        ellipsis: true,
      });

    if (report.subtitle) {
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#dbeafe')
        .text(pdfSafe(report.subtitle), left + 18, y + 42, {
          width: contentWidth - 36,
          ellipsis: true,
        });
    }

    y += headerHeight + 12;

    // Meta line
    doc.fillColor('#374151').font('Helvetica').fontSize(9);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, left, y, {
      width: contentWidth / 2,
    });
    const filterText =
      report.filters && report.filters.length > 0
        ? `Filters: ${report.filters.join('   |   ')}`
        : 'Filters: None';
    doc.text(pdfSafe(filterText), left + contentWidth / 2, y, {
      width: contentWidth / 2,
      align: 'right',
      ellipsis: true,
    });
    y += 20;

    // KPI cards
    if (report.kpis && report.kpis.length > 0) {
      y = this.drawPdfKpis(doc, report.kpis, left, contentWidth, y);
    }

    // Charts / graphs
    if (report.charts && report.charts.length > 0) {
      y = this.drawPdfCharts(doc, report.charts, left, contentWidth, y, pageBottom, report.title);
    }

    // Tables (a table can opt out of the PDF when a chart above it already
    // shows the same data).
    for (const table of report.tables.filter((item) => !item.hideInPdf)) {
      // Keep at least a few rows on the page so a table never starts with a
      // stranded header at the very bottom.
      if (y > pageBottom - 110) {
        doc.addPage();
        y = doc.page.margins.top;
        y = this.drawPdfRunningHeader(doc, report.title, left, contentWidth, y);
      }

      y = this.drawPdfTable(doc, table, report.title, left, contentWidth, y, pageBottom);
    }
  }

  private drawPdfRunningHeader(
    doc: PDFKit.PDFDocument,
    title: string,
    left: number,
    contentWidth: number,
    y: number
  ): number {
    // Repeat the logo + company name brand strip atop every continued page.
    y = this.drawPdfBrandHeader(doc, left, contentWidth, y);
    doc
      .fillColor(HEADER_BG_PDF)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(pdfSafe(`${title} (continued)`), left, y, { width: contentWidth });
    doc
      .moveTo(left, y + 15)
      .lineTo(left + contentWidth, y + 15)
      .lineWidth(0.5)
      .strokeColor('#cbd5e1')
      .stroke();
    return y + 24;
  }

  private drawPdfKpis(
    doc: PDFKit.PDFDocument,
    kpis: ReportPayload['kpis'],
    left: number,
    contentWidth: number,
    y: number
  ): number {
    const items = kpis ?? [];
    if (items.length === 0) return y;

    const gap = 10;
    const cardHeight = 46;
    const rows = this.kpiRows(items);

    rows.forEach((rowItems) => {
      const cols = rowItems.length;
      const cardWidth = (contentWidth - gap * (cols - 1)) / cols;

      rowItems.forEach((kpi, col) => {
        const x = left + col * (cardWidth + gap);

        doc
          .roundedRect(x, y, cardWidth, cardHeight, 6)
          .fillAndStroke('#f1f5f9', '#e2e8f0');

        doc
          .fillColor('#64748b')
          .font('Helvetica')
          .fontSize(7.5)
          .text(pdfSafe(kpi.label), x + 10, y + 8, {
            width: cardWidth - 20,
            ellipsis: true,
          });

        doc
          .fillColor('#0f172a')
          .font('Helvetica-Bold')
          .fontSize(14)
          .text(pdfSafe(displayValue(kpi.value)), x + 10, y + 21, {
            width: cardWidth - 20,
            ellipsis: true,
          });
      });

      y += cardHeight + gap;
    });

    return y + 4;
  }

  /**
   * Group KPI cards into aligned rows: cards belonging to the same measurement
   * unit (label ends with "(KG)" etc.) stay on one row, so the PDF shows
   * Inward / Outward / Current Stock together for each unit, followed by the
   * unit-less totals. Groups of up to four cards fill a single row.
   */
  private kpiRows(items: ReportKpi[]): ReportKpi[][] {
    const groups: ReportKpi[][] = [];
    let currentTag: string | null = null;

    items.forEach((item) => {
      const match = /\(([^()]+)\)\s*$/.exec(item.label ?? '');
      const tag = match ? match[1] : null;

      if (groups.length > 0 && tag === currentTag) {
        groups[groups.length - 1].push(item);
      } else {
        groups.push([item]);
        currentTag = tag;
      }
    });

    const rows: ReportKpi[][] = [];
    groups.forEach((group) => {
      const perRow = group.length <= 4 ? group.length : 3;
      for (let index = 0; index < group.length; index += perRow) {
        rows.push(group.slice(index, index + perRow));
      }
    });

    return rows;
  }

  // ---------------------------------------------------------------------------
  // PDF charts
  // ---------------------------------------------------------------------------
  private drawPdfCharts(
    doc: PDFKit.PDFDocument,
    charts: ReportChart[],
    left: number,
    contentWidth: number,
    startY: number,
    pageBottom: number,
    reportTitle: string
  ): number {
    if (charts.length === 0) return startY;

    const gap = 12;
    const cols = charts.length === 1 ? 1 : 2;
    const cardWidth = (contentWidth - gap * (cols - 1)) / cols;
    const cardHeight = 200;
    const rowHeight = cardHeight + gap;

    let y = startY + 6;
    const sectionTitle = (continued: boolean) => {
      doc
        .fillColor(HEADER_BG_PDF)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(
          pdfSafe(continued ? 'Charts & Graphs (continued)' : 'Charts & Graphs'),
          left,
          y,
          { width: contentWidth }
        );
      y += 16;
    };

    if (y + 16 + rowHeight > pageBottom) {
      doc.addPage();
      y = doc.page.margins.top;
      y = this.drawPdfRunningHeader(doc, reportTitle, left, contentWidth, y);
    }
    sectionTitle(false);

    charts.forEach((chart, index) => {
      const col = index % cols;
      if (col === 0 && index > 0) {
        y += rowHeight;
        if (y + rowHeight > pageBottom) {
          doc.addPage();
          y = doc.page.margins.top;
          y = this.drawPdfRunningHeader(doc, reportTitle, left, contentWidth, y);
          sectionTitle(true);
        }
      }
      const x = left + col * (cardWidth + gap);
      this.drawPdfChartCard(doc, chart, x, y, cardWidth, cardHeight);
    });

    y += cardHeight + 12;

    // Restore text state for subsequent tables.
    doc.fillColor('#000000').font('Helvetica').fontSize(8);
    return y;
  }

  private drawPdfChartCard(
    doc: PDFKit.PDFDocument,
    chart: ReportChart,
    x: number,
    y: number,
    width: number,
    height: number
  ) {
    doc.roundedRect(x, y, width, height, 8).fillAndStroke('#ffffff', '#e2e8f0');

    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(pdfSafe(chart.title), x + 12, y + 10, {
        width: width - 24,
        ellipsis: true,
      });

    if (chart.note) {
      doc
        .fillColor('#64748b')
        .font('Helvetica-Oblique')
        .fontSize(7.5)
        .text(pdfSafe(chart.note), x + 12, y + 23, {
          width: width - 24,
          ellipsis: true,
        });
    }

    const plotTop = y + (chart.note ? 38 : 30);
    const plotHeight = Math.max(height - (plotTop - y) - 12, 20);
    const plotX = x + 12;
    const plotWidth = width - 24;

    if (chart.type === 'bar') {
      this.drawBarChart(doc, plotX, plotTop, plotWidth, plotHeight, chart.categories, chart.series);
    } else {
      this.drawPieChart(doc, plotX, plotTop, plotWidth, plotHeight, chart.data);
    }
  }

  private drawBarChart(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    width: number,
    height: number,
    categories: string[],
    series: ReportBarSeries[]
  ) {
    if (categories.length === 0 || series.length === 0) {
      this.drawChartEmpty(doc, x, y, width, height);
      return;
    }

    // Legend
    let lx = x;
    series.forEach((s, index) => {
      const color = s.color ?? CHART_PALETTE[index % CHART_PALETTE.length];
      const label = this.fitText(doc, pdfSafe(s.name), 96, 'Helvetica', 7.5);
      const labelWidth = doc.widthOfString(label);
      if (lx + 8 + 4 + labelWidth > x + width) return;
      doc.rect(lx, y + 1, 8, 8).fill(color);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(7.5)
        .text(label, lx + 11, y, { lineBreak: false });
      lx += 11 + labelWidth + 14;
    });

    const plotTop = y + 14;
    const axisLeft = x + 34;
    const axisBottom = y + height - 15;
    const plotWidth = width - 34;
    const plotHeight = axisBottom - plotTop;
    if (plotWidth <= 0 || plotHeight <= 0) return;

    const maxValue = Math.max(
      0,
      ...series.flatMap((s) => s.values.filter((v) => Number.isFinite(v)))
    );
    const scaleMax = niceMax(maxValue || 1);

    // Gridlines + value labels
    const gridLines = 5;
    for (let g = 0; g <= gridLines; g += 1) {
      const gy = axisBottom - (plotHeight * g) / gridLines;
      const value = (scaleMax * g) / gridLines;
      doc
        .moveTo(axisLeft, gy)
        .lineTo(axisLeft + plotWidth, gy)
        .lineWidth(0.4)
        .strokeColor(g === 0 ? '#cbd5e1' : '#eef2f7')
        .stroke();
      doc
        .fillColor('#94a3b8')
        .font('Helvetica')
        .fontSize(6.5)
        .text(formatCompact(value), x, gy - 4, { width: 30, align: 'right', lineBreak: false });
    }

    // Y axis line
    doc
      .moveTo(axisLeft, plotTop)
      .lineTo(axisLeft, axisBottom)
      .lineWidth(0.6)
      .strokeColor('#cbd5e1')
      .stroke();

    // Bars
    const groupCount = categories.length;
    const groupWidth = plotWidth / groupCount;
    const innerPad = Math.min(groupWidth * 0.16, 9);
    const barArea = Math.max(groupWidth - innerPad * 2, 4);
    const barGap = 1.5;
    const barWidth = Math.max(
      Math.min(barArea / series.length - barGap, 28),
      1.5
    );
    const groupBarsWidth =
      series.length * barWidth + (series.length - 1) * barGap;

    categories.forEach((cat, ci) => {
      const groupX = axisLeft + ci * groupWidth + innerPad;
      const barStartX = groupX + Math.max((barArea - groupBarsWidth) / 2, 0);
      series.forEach((s, si) => {
        const raw = s.values[ci];
        const value = Number.isFinite(raw) ? Math.max(0, raw) : 0;
        const barHeight = scaleMax > 0 ? (value / scaleMax) * plotHeight : 0;
        if (barHeight <= 0) return;
        const bx = barStartX + si * (barWidth + barGap);
        doc
          .rect(bx, axisBottom - barHeight, barWidth, barHeight)
          .fill(s.color ?? CHART_PALETTE[si % CHART_PALETTE.length]);
      });

      const label = this.fitText(doc, pdfSafe(cat), groupWidth - 2, 'Helvetica', 6.5);
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(6.5)
        .text(label, axisLeft + ci * groupWidth, axisBottom + 4, {
          width: groupWidth,
          align: 'center',
          lineBreak: false,
        });
    });
  }

  private drawPieChart(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    width: number,
    height: number,
    data: ReportPieDatum[]
  ) {
    const valid = (data ?? []).filter((d) => Number.isFinite(d.value) && d.value > 0);
    if (valid.length === 0) {
      this.drawChartEmpty(doc, x, y, width, height);
      return;
    }

    // Keep the chart readable: top 7 slices + "Other".
    let items: ReportPieDatum[] = [...valid].sort((a, b) => b.value - a.value);
    if (items.length > 8) {
      const rest = items.slice(7).reduce((sum, d) => sum + d.value, 0);
      items = [...items.slice(0, 7), { label: 'Other', value: rest }];
    }

    const total = items.reduce((sum, d) => sum + d.value, 0);

    // Legend sits below the pie, as on screen, so lay it out first and give the
    // pie whatever height is left over.
    const legendFontSize = 7;
    const markerSize = 6;
    const markerGap = 4;
    const itemGap = 10;
    const legendRowHeight = 12;
    const maxLabelWidth = Math.max(width * 0.46, 60);

    doc.font('Helvetica').fontSize(legendFontSize);
    const legendRows: Array<Array<{ index: number; label: string; width: number }>> = [];
    let currentRow: Array<{ index: number; label: string; width: number }> = [];
    let currentRowWidth = 0;
    items.forEach((datum, index) => {
      // The on-screen tooltip value is printed next to the name so the PDF
      // legend reads "Material (120)" for every slice.
      const label = this.fitText(
        doc,
        `${pdfSafe(datum.label)} (${displayValue(datum.value)})`,
        maxLabelWidth,
        'Helvetica',
        legendFontSize
      );
      const entryWidth = markerSize + markerGap + doc.widthOfString(label);
      if (currentRow.length > 0 && currentRowWidth + itemGap + entryWidth > width) {
        legendRows.push(currentRow);
        currentRow = [];
        currentRowWidth = 0;
      }
      currentRowWidth =
        currentRow.length === 0 ? entryWidth : currentRowWidth + itemGap + entryWidth;
      currentRow.push({ index, label, width: entryWidth });
    });
    if (currentRow.length > 0) legendRows.push(currentRow);

    const legendHeight = legendRows.length * legendRowHeight;
    const pieHeight = Math.max(height - legendHeight - 4, 24);
    const radius = Math.max(Math.min(pieHeight, width) / 2 - 2, 10);
    const cx = x + width / 2;
    const cy = y + pieHeight / 2;

    // Slices are built as explicit wedges (centre -> rim -> arc -> centre)
    // because PDFKit's `arc()` starts a new sub-path, which would leave the
    // centre out of the fill and render each slice as a lopsided chord.
    doc.save();
    doc.lineWidth(0.4);
    let angle = -Math.PI / 2;
    items.forEach((datum, index) => {
      const sweep = (datum.value / total) * Math.PI * 2;
      this.drawPieSector(doc, cx, cy, radius, angle, angle + sweep, this.pieColor(datum, index));
      angle += sweep;
    });
    doc.restore();

    // Legend: coloured marker + material name, centred rows under the pie.
    let ly = y + pieHeight + 4;
    legendRows.forEach((row) => {
      const rowWidth = row.reduce((sum, entry, i) => sum + entry.width + (i > 0 ? itemGap : 0), 0);
      let lx = x + Math.max((width - rowWidth) / 2, 0);
      row.forEach((entry) => {
        doc
          .rect(lx, ly + 2.5, markerSize, markerSize)
          .fill(this.pieColor(items[entry.index], entry.index));
        doc
          .fillColor('#475569')
          .font('Helvetica')
          .fontSize(legendFontSize)
          .text(entry.label, lx + markerSize + markerGap, ly + 1, { lineBreak: false });
        lx += entry.width + itemGap;
      });
      ly += legendRowHeight;
    });
  }

  private pieColor(datum: ReportPieDatum, index: number): string {
    return datum.color ?? PIE_PALETTE[index % PIE_PALETTE.length];
  }

  /** Fill a single pie wedge from `startAngle` to `endAngle` (radians). */
  private drawPieSector(
    doc: PDFKit.PDFDocument,
    cx: number,
    cy: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    color: string
  ) {
    const sweep = Math.min(Math.max(endAngle - startAngle, 0), Math.PI * 2);
    if (sweep <= 0 || radius <= 0) return;

    doc.moveTo(cx, cy);
    doc.lineTo(cx + Math.cos(startAngle) * radius, cy + Math.sin(startAngle) * radius);

    // Split the sweep into <= 90deg segments; each one is a cubic Bezier that
    // traces the circular arc.
    const segments = Math.max(1, Math.ceil(sweep / (Math.PI / 2)));
    const segmentSweep = sweep / segments;
    const handle = (4 / 3) * Math.tan(segmentSweep / 4) * radius;

    let fromAngle = startAngle;
    for (let i = 0; i < segments; i += 1) {
      const toAngle = fromAngle + segmentSweep;
      const fromX = cx + Math.cos(fromAngle) * radius;
      const fromY = cy + Math.sin(fromAngle) * radius;
      const toX = cx + Math.cos(toAngle) * radius;
      const toY = cy + Math.sin(toAngle) * radius;
      doc.bezierCurveTo(
        fromX - Math.sin(fromAngle) * handle,
        fromY + Math.cos(fromAngle) * handle,
        toX + Math.sin(toAngle) * handle,
        toY - Math.cos(toAngle) * handle,
        toX,
        toY
      );
      fromAngle = toAngle;
    }

    // Stroking with the fill colour closes hairline seams between slices.
    doc.closePath();
    doc.fillAndStroke(color, color);
  }

  private drawChartEmpty(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    width: number,
    height: number
  ) {
    doc
      .fillColor('#9ca3af')
      .font('Helvetica-Oblique')
      .fontSize(8)
      .text('No data available for the current selection.', x, y + height / 2 - 5, {
        width,
        align: 'center',
      });
  }

  /** Truncate text with an ellipsis so it fits the given width at the given font. */
  private fitText(
    doc: PDFKit.PDFDocument,
    text: string,
    maxWidth: number,
    fontName: string,
    fontSize: number
  ): string {
    doc.font(fontName).fontSize(fontSize);
    if (doc.widthOfString(text) <= maxWidth) return text;
    const ellipsis = '...';
    const ellipsisWidth = doc.widthOfString(ellipsis);
    let trimmed = text;
    while (trimmed.length > 0 && doc.widthOfString(trimmed) + ellipsisWidth > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed.length > 0 ? `${trimmed}${ellipsis}` : '';
  }

  private drawPdfTable(
    doc: PDFKit.PDFDocument,
    table: ReportTable,
    reportTitle: string,
    left: number,
    contentWidth: number,
    startY: number,
    pageBottom: number
  ): number {
    const cols = table.columns;
    if (cols.length === 0) {
      return startY;
    }

    const weights = cols.map((c) => (c.width && c.width > 0 ? c.width : 1));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    const widths = weights.map((w) => (contentWidth * w) / totalWeight);
    const xs: number[] = [];
    let running = left;
    for (const w of widths) {
      xs.push(running);
      running += w;
    }

    let y = startY;

    // Table title
    doc
      .fillColor(HEADER_BG_PDF)
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(pdfSafe(table.title), left, y, { width: contentWidth });
    y += 17;

    if (table.note) {
      doc
        .fillColor('#6b7280')
        .font('Helvetica-Oblique')
        .fontSize(8)
        .text(pdfSafe(table.note), left, y, { width: contentWidth });
      y += 13;
    }

    // Size the header band from the wrapped header text so long column names
    // ("Total Outward", "Expired Qty") fit on two lines instead of being
    // clipped by a fixed-height strip.
    doc.font('Helvetica-Bold').fontSize(8);
    let headerHeight = 18;
    cols.forEach((col, i) => {
      const needed =
        doc.heightOfString(pdfSafe(col.header) || ' ', {
          width: widths[i] - 8,
        }) + 8;
      headerHeight = Math.max(headerHeight, Math.min(needed, 34));
    });

    const drawHeader = () => {
      let x = left;
      doc.font('Helvetica-Bold').fontSize(8);
      cols.forEach((col, i) => {
        doc.rect(x, y, widths[i], headerHeight).fill(ACCENT_BG_PDF);
        doc
          .fillColor('#ffffff')
          .text(pdfSafe(col.header), x + 4, y + 6, {
            width: widths[i] - 8,
            align: col.align ?? 'left',
          });
        x += widths[i];
      });
      doc.fillColor('#000000');
      y += headerHeight;
    };

    drawHeader();

    if (table.rows.length === 0) {
      doc
        .font('Helvetica-Oblique')
        .fontSize(8)
        .fillColor('#9ca3af')
        .text('No records for the current selection.', left + 4, y + 6, {
          width: contentWidth - 8,
        });
      return y + 24;
    }

    doc.font('Helvetica').fontSize(7.5);

    table.rows.forEach((row, rowIndex) => {
      // Measure row height with wrapping
      let rowHeight = 15;
      for (let i = 0; i < cols.length; i += 1) {
        const text = pdfSafe(displayValue(row[cols[i].key]));
        const height = doc.heightOfString(text || ' ', { width: widths[i] - 8 });
        rowHeight = Math.max(rowHeight, Math.min(height + 6, 60));
      }

      if (y + rowHeight > pageBottom) {
        doc.addPage();
        y = doc.page.margins.top;
        y = this.drawPdfRunningHeader(
          doc,
          reportTitle,
          left,
          contentWidth,
          y
        );
        doc
          .fillColor(HEADER_BG_PDF)
          .font('Helvetica-Bold')
          .fontSize(11)
          .text(pdfSafe(`${table.title} (continued)`), left, y, {
            width: contentWidth,
          });
        y += 17;
        drawHeader();
        doc.font('Helvetica').fontSize(7.5);
      }

      if (rowIndex % 2 === 0) {
        doc.rect(left, y, contentWidth, rowHeight).fill(STRIPE_BG_PDF);
      }

      let x = left;
      cols.forEach((col, i) => {
        doc
          .rect(x, y, widths[i], rowHeight)
          .lineWidth(0.4)
          .strokeColor(BORDER_PDF)
          .stroke();
        doc
          .fillColor('#1f2937')
          .font('Helvetica')
          .fontSize(7.5)
          .text(pdfSafe(displayValue(row[col.key])), x + 4, y + 3, {
            width: widths[i] - 8,
            align: col.align ?? 'left',
          });
        x += widths[i];
      });
      y += rowHeight;
    });

    return y + 16;
  }

  private renderPdfFooters(doc: PDFKit.PDFDocument, report: ReportPayload) {
    const range = doc.bufferedPageRange();
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const left = doc.page.margins.left;

    for (let pageIndex = range.start; pageIndex < range.start + range.count; pageIndex += 1) {
      doc.switchToPage(pageIndex);
      // Footers are stamped inside the bottom margin; without this PDFKit would
      // treat the text as overflowing and paginate, duplicating pages.
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 24;
      const pageNumber = pageIndex - range.start + 1;

      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#9ca3af')
        .text('Generated by Rubber MES', left, footerY, {
          width: contentWidth / 2,
          align: 'left',
        });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#9ca3af')
        .text(
          `${pdfSafe(report.title)}   |   Page ${pageNumber} of ${range.count}`,
          left + contentWidth / 2,
          footerY,
          { width: contentWidth / 2, align: 'right' }
        );
    }
  }
}
