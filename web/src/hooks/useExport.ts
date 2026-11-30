'use client';

import api from '@/lib/api';
import type { ExportFormat, ExportReport } from '@/types/export-report';

function slugify(value: string): string {
  return (
    (value || 'report')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'report'
  );
}

export async function exportReport(
  report: ExportReport,
  format: ExportFormat
): Promise<void> {
  const res = await api.post(
    '/export/report',
    { ...report, format },
    { responseType: 'blob' }
  );

  const mime =
    format === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const blob = new Blob([res.data as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `${slugify(report.fileName || report.title)}-${stamp}.${
    format === 'pdf' ? 'pdf' : 'xlsx'
  }`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
