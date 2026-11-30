import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { PassThrough } from 'stream';

import type {
  ReportFormat,
  ReportPayload,
  ReportTable,
} from './export.types';

const HEADER_BG = 'FF1E3A8A';
const HEADER_BG_PDF = '#1e3a8a';
const ACCENT_BG_PDF = '#2563eb';
const STRIPE_BG_PDF = '#f8fafc';
const BORDER_PDF = '#e5e7eb';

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

    // Tables
    for (const table of report.tables) {
      if (y > pageBottom - 70) {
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
