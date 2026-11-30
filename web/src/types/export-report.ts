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
}

export interface ExportKpi {
  label: string;
  value: string | number;
  hint?: string;
}

export interface ExportReport {
  title: string;
  subtitle?: string;
  filters?: string[];
  kpis?: ExportKpi[];
  tables: ExportTable[];
  fileName?: string;
}
