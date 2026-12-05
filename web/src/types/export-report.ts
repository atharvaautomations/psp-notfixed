export type ExportFormat = 'pdf' | 'excel';

export interface ExportColumn {
  header: string;
  key: string;
  /** Relative column width weight (default 1). */
  width?: number;
  align?: 'left' | 'right' | 'center';
}

export interface ExportTable {
  title: string;
  columns: ExportColumn[];
  rows: Array<Record<string, any>>;
  note?: string;
  /**
   * Keep this table out of the PDF export (used when a chart already shows the
   * same data). The Excel export still includes it.
   */
  hideInPdf?: boolean;
}

export interface ExportKpi {
  label: string;
  value: string | number;
  hint?: string;
}

export interface ExportBarSeries {
  name: string;
  color?: string;
  values: number[];
}

export interface ExportBarChart {
  type: 'bar';
  title: string;
  categories: string[];
  series: ExportBarSeries[];
  note?: string;
}

export interface ExportPieDatum {
  label: string;
  value: number;
  color?: string;
}

export interface ExportPieChart {
  type: 'pie';
  title: string;
  data: ExportPieDatum[];
  note?: string;
}

export type ExportChart = ExportBarChart | ExportPieChart;

export interface ExportReport {
  title: string;
  subtitle?: string;
  filters?: string[];
  kpis?: ExportKpi[];
  charts?: ExportChart[];
  tables: ExportTable[];
  fileName?: string;
}
