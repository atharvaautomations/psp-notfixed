'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';

import { Button } from './button';
import { toast } from './use-toast';
import { exportReport } from '@/hooks/useExport';
import type { ExportFormat, ExportReport } from '@/types/export-report';

interface ExportButtonProps {
  getReport: () => ExportReport;
  disabled?: boolean;
  label?: string;
  className?: string;
  /**
   * Formats offered by the button. With a single format the click exports it
   * straight away instead of opening the format menu.
   */
  formats?: ExportFormat[];
}

export function ExportButton({
  getReport,
  disabled,
  label = 'Export',
  className,
  formats = ['excel', 'pdf'],
}: ExportButtonProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const onlyFormat = formats.length === 1 ? formats[0] : null;

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const run = async (format: ExportFormat) => {
    setOpen(false);
    try {
      setBusy(format);
      const report = getReport();

      if (!report.tables || report.tables.every((t) => t.rows.length === 0)) {
        toast({
          title: 'Nothing to export',
          description: 'There is no data for the current filters.',
          variant: 'destructive',
        });
        return;
      }

      await exportReport(report, format);
      toast({
        title: `${format === 'pdf' ? 'PDF' : 'Excel'} export ready`,
        description: 'Your download should start automatically.',
      });
    } catch (error: any) {
      toast({
        title: 'Export failed',
        description:
          error?.response?.data?.message ??
          error?.message ??
          'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`relative ${className ?? ''}`} ref={containerRef}>
      <Button
        variant="outline"
        onClick={() => (onlyFormat ? run(onlyFormat) : setOpen((prev) => !prev))}
        disabled={disabled || busy !== null}
        className="flex items-center gap-2"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        {label}
      </Button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg">
          {formats.includes('excel') && (
            <button
              type="button"
              onClick={() => run('excel')}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-green-600" />
              Export as Excel
            </button>
          )}
          {formats.includes('pdf') && (
            <button
              type="button"
              onClick={() => run('pdf')}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50"
            >
              <FileText className="h-4 w-4 text-red-600" />
              Export as PDF
            </button>
          )}
        </div>
      )}
    </div>
  );
}
