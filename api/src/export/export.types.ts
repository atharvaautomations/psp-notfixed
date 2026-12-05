export type ReportFormat = 'excel' | 'pdf';

export interface ReportColumn {
  header: string;
  key: string;
  /** Relative column width weight (default 1). */
  width?: number;
  align?: 'left' | 'right' | 'center';
}

export interface ReportTable {
  title: string;
  columns: ReportColumn[];
  rows: Array<Record<string, any>>;
  note?: string;
  /**
   * Keep this table out of the PDF export (used when a chart already shows the
   * same data). The Excel export still includes it.
   */
  hideInPdf?: boolean;
}

export interface ReportKpi {
  label: string;
  value: string | number;
  hint?: string;
}

export interface ReportBarSeries {
  name: string;
  color?: string;
  values: number[];
}

export interface ReportBarChart {
  type: 'bar';
  title: string;
  categories: string[];
  series: ReportBarSeries[];
  note?: string;
}

export interface ReportPieDatum {
  label: string;
  value: number;
  color?: string;
}

export interface ReportPieChart {
  type: 'pie';
  title: string;
  data: ReportPieDatum[];
  note?: string;
}

export type ReportChart = ReportBarChart | ReportPieChart;

export interface ReportPayload {
  title: string;
  subtitle?: string;
  filters?: string[];
  kpis?: ReportKpi[];
  charts?: ReportChart[];
  tables: ReportTable[];
  fileName?: string;
  format?: ReportFormat;
}
