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
}

export interface ReportKpi {
  label: string;
  value: string | number;
  hint?: string;
}

export interface ReportPayload {
  title: string;
  subtitle?: string;
  filters?: string[];
  kpis?: ReportKpi[];
  tables: ReportTable[];
  fileName?: string;
  format?: ReportFormat;
}
