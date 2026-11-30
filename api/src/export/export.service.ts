import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { PassThrough } from 'stream';

import type {
  ReportBarSeries,
  ReportChart,
  ReportFormat,
  ReportPayload,
  ReportPieDatum,
  ReportTable,
} from './export.types';

const HEADER_BG = 'FF1E3A8A';
const HEADER_BG_PDF = '#1e3a8a';
const ACCENT_BG_PDF = '#2563eb';
const STRIPE_BG_PDF = '#f8fafc';
const BORDER_PDF = '#e5e7eb';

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

const NICE_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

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

    this.buildExcelSummary(workbook, report);

    const usedNames = new Set<string>(['Summary']);
    for (const table of report.tables) {
      this.buildExcelTable(workbook, table, usedNames);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer as ArrayBuffer);
  }

  private buildExcelSummary(workbook: ExcelJS.Workbook, report: ReportPayload) {
    const sheet = workbook.addWorksheet('Summary', {
      views: [{ showGridLines: false }],
    });

    sheet.getColumn(1).width = 30;
    sheet.getColumn(2).width = 24;
    sheet.getColumn(3).width = 30;
    sheet.getColumn(4).width = 24;

    sheet.mergeCells('A1:D1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = report.title;
    titleCell.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(1).height = 32;

    let row = 2;

    if (report.subtitle) {
      sheet.mergeCells(`A${row}:D${row}`);
      const sub = sheet.getCell(`A${row}`);
      sub.value = report.subtitle;
      sub.font = { italic: true, size: 11, color: { argb: 'FF6B7280' } };
      sub.alignment = { indent: 1 };
      row += 1;
    }

    row += 1;
    sheet.getCell(`A${row}`).value = 'Generated On';
    sheet.getCell(`A${row}`).font = { bold: true, color: { argb: 'FF374151' } };
    sheet.getCell(`B${row}`).value = new Date().toLocaleString();
    row += 1;

    sheet.getCell(`A${row}`).value = 'Filters';
    sheet.getCell(`A${row}`).font = { bold: true, color: { argb: 'FF374151' } };
    sheet.mergeCells(`B${row}:D${row}`);
    sheet.getCell(`B${row}`).value =
      report.filters && report.filters.length > 0 ? report.filters.join('   |   ') : 'None';
    row += 2;

    if (report.kpis && report.kpis.length > 0) {
      sheet.mergeCells(`A${row}:D${row}`);
      const kpiTitle = sheet.getCell(`A${row}`);
      kpiTitle.value = 'Key Metrics';
      kpiTitle.font = { bold: true, size: 12, color: { argb: 'FF1E3A8A' } };
      row += 1;

      const header = sheet.getRow(row);
      header.values = ['Metric', 'Value'];
      this.styleExcelHeaderRow(header, 2);
      row += 1;

      for (const kpi of report.kpis) {
        const r = sheet.getRow(row);
        r.getCell(1).value = kpi.label;
        r.getCell(2).value = kpi.value as any;
        r.getCell(1).font = { color: { argb: 'FF374151' } };
        r.getCell(2).font = { bold: true, color: { argb: 'FF111827' } };
        r.getCell(1).border = this.thinBorder();
        r.getCell(2).border = this.thinBorder();
        r.getCell(2).alignment = { horizontal: 'right' };
        if (row % 2 === 0) {
          r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          r.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
        row += 1;
      }
    }
  }

  private buildExcelTable(
    workbook: ExcelJS.Workbook,
    table: ReportTable,
    usedNames: Set<string>
  ) {
    const name = this.uniqueSheetName(table.title || 'Data', usedNames);
    const sheet = workbook.addWorksheet(name, { views: [{ showGridLines: true }] });

    const cols = table.columns;
    cols.forEach((col, index) => {
      sheet.getColumn(index + 1).width = clamp(
        Math.round((col.width ?? 1) * 18),
        12,
        46
      );
    });

    sheet.mergeCells(1, 1, 1, cols.length);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value = table.title;
    titleCell.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(1).height = 26;

    let headerRowIndex = 3;
    if (table.note) {
      sheet.mergeCells(2, 1, 2, cols.length);
      const note = sheet.getCell(2, 1);
      note.value = table.note;
      note.font = { italic: true, size: 10, color: { argb: 'FF6B7280' } };
    }

    const header = sheet.getRow(headerRowIndex);
    header.values = cols.map((c) => c.header);
    this.styleExcelHeaderRow(header, cols.length);
    cols.forEach((col, index) => {
      header.getCell(index + 1).alignment = {
        horizontal: col.align ?? 'left',
        vertical: 'middle',
      };
    });

    let rowIndex = headerRowIndex + 1;
    for (const row of table.rows) {
      const r = sheet.getRow(rowIndex);
      cols.forEach((col, index) => {
        const cell = r.getCell(index + 1);
        const raw = row[col.key];
        cell.value = raw === undefined ? null : raw;
        cell.border = this.thinBorder();
        cell.alignment = { horizontal: col.align ?? 'left', vertical: 'middle' };
        if ((rowIndex - headerRowIndex) % 2 === 0) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
      });
      rowIndex += 1;
    }

    sheet.views = [{ state: 'frozen', ySplit: headerRowIndex, showGridLines: true }];
    if (table.rows.length > 0) {
      sheet.autoFilter = {
        from: { row: headerRowIndex, column: 1 },
        to: { row: rowIndex - 1, column: cols.length },
      };
    }
  }

  private styleExcelHeaderRow(row: ExcelJS.Row, columnCount: number) {
    for (let i = 1; i <= columnCount; i += 1) {
      const cell = row.getCell(i);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
      cell.alignment = { vertical: 'middle' };
      cell.border = this.thinBorder();
    }
    row.height = 20;
  }

  private thinBorder(): Partial<ExcelJS.Borders> {
    const side = { style: 'thin' as const, color: { argb: 'FFD1D5DB' } };
    return { top: side, left: side, bottom: side, right: side };
  }

  private uniqueSheetName(base: string, used: Set<string>): string {
    const sanitized = (base || 'Data').replace(/[\\/*?:[\]]/g, ' ').trim() || 'Data';
    let name = sanitized.slice(0, 31);
    let counter = 1;
    while (used.has(name)) {
      const suffix = ` (${counter})`;
      name = `${sanitized.slice(0, 31 - suffix.length)}${suffix}`;
      counter += 1;
    }
    used.add(name);
    return name;
  }

  // ---------------------------------------------------------------------------
  // PDF
  // ---------------------------------------------------------------------------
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

    // Tables
    for (const table of report.tables) {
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

    const cols = Math.min(4, items.length);
    const gap = 10;
    const cardWidth = (contentWidth - gap * (cols - 1)) / cols;
    const cardHeight = 46;
    const rows = Math.ceil(items.length / cols);

    items.forEach((kpi, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = left + col * (cardWidth + gap);
      const cy = y + row * (cardHeight + gap);

      doc
        .roundedRect(x, cy, cardWidth, cardHeight, 6)
        .fillAndStroke('#f1f5f9', '#e2e8f0');

      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(7.5)
        .text(pdfSafe(kpi.label), x + 10, cy + 8, {
          width: cardWidth - 20,
          ellipsis: true,
        });

      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(14)
        .text(pdfSafe(displayValue(kpi.value)), x + 10, cy + 21, {
          width: cardWidth - 20,
          ellipsis: true,
        });
    });

    return y + rows * (cardHeight + gap) + 4;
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
    const radius = Math.max(Math.min(height, width * 0.42) / 2 - 2, 10);
    const cx = x + radius + 6;
    const cy = y + height / 2;

    if (items.length === 1) {
      doc.circle(cx, cy, radius).fill(this.chartColor(items[0], 0));
    } else {
      // `arc` is supported by PDFKit at runtime but missing from its typings.
      const pathDoc = doc as unknown as {
        moveTo(x: number, y: number): void;
        arc(x: number, y: number, r: number, start: number, end: number, ccw?: boolean): void;
      };
      let angle = -Math.PI / 2;
      items.forEach((datum, index) => {
        const sweep = (datum.value / total) * Math.PI * 2;
        pathDoc.moveTo(cx, cy);
        pathDoc.arc(cx, cy, radius, angle, angle + sweep, false);
        doc.closePath().fill(this.chartColor(datum, index));
        angle += sweep;
      });
    }

    // Donut hole + total
    const hole = radius * 0.55;
    doc.circle(cx, cy, hole).fill('#ffffff');
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(formatCompact(total), cx - hole, cy - 12, {
        width: hole * 2,
        align: 'center',
        lineBreak: false,
      });
    doc
      .fillColor('#94a3b8')
      .font('Helvetica')
      .fontSize(6)
      .text('TOTAL', cx - hole, cy + 1, {
        width: hole * 2,
        align: 'center',
        lineBreak: false,
      });

    // Legend
    const legendX = cx + radius + 16;
    const legendWidth = x + width - legendX;
    if (legendWidth <= 20) return;

    const rowHeight = Math.min(15, height / Math.max(items.length, 1));
    let ly = y + Math.max(2, (height - items.length * rowHeight) / 2);
    items.forEach((datum, index) => {
      if (ly + rowHeight > y + height + 0.5) return;
      doc.rect(legendX, ly + 2.5, 8, 8).fill(this.chartColor(datum, index));
      const percent = ((datum.value / total) * 100).toFixed(1);
      const label = this.fitText(
        doc,
        pdfSafe(datum.label),
        legendWidth - 58,
        'Helvetica',
        7
      );
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(7)
        .text(`${label}  ${formatCompact(datum.value)} (${percent}%)`, legendX + 12, ly, {
          width: legendWidth - 12,
          lineBreak: false,
        });
      ly += rowHeight;
    });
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

  private chartColor(datum: ReportPieDatum | ReportBarSeries, index: number): string {
    return datum.color ?? CHART_PALETTE[index % CHART_PALETTE.length];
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

    const headerHeight = 18;

    const drawHeader = () => {
      let x = left;
      doc.font('Helvetica-Bold').fontSize(8);
      cols.forEach((col, i) => {
        doc.rect(x, y, widths[i], headerHeight).fill(ACCENT_BG_PDF);
        doc
          .fillColor('#ffffff')
          .text(pdfSafe(col.header), x + 4, y + 5, {
            width: widths[i] - 8,
            align: col.align ?? 'left',
            ellipsis: true,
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
