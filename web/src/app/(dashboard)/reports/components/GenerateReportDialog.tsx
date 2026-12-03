'use client';

import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/use-toast';
import { exportReport } from '@/hooks/useExport';
import type { ExportFormat } from '@/types/export-report';
import { useAuth } from '@/contexts/auth-context';
import api from '@/lib/api';

import {
  UnitFilter,
  UNIT_FILTER_OPTIONS,
  useInventoryMaterials,
  useInventorySummary,
  useInventoryTrend,
  useTopInventoryMaterials,
} from '@/hooks/useInventory';
import {
  useDashboardActivity,
  useDashboardSummary,
  useDashboardTopMaterials,
  useDashboardTrend,
} from '@/hooks/useDashboard';
import { useAlerts } from '@/hooks/useAlerts';
import { useInwardData } from '@/hooks/useInward';
import { useOutwardAnalytics, useOutwardData } from '@/hooks/useOutwards';
import { useRequisitionList } from '@/hooks/useRequisition';

import {
  buildDashboardReport,
  buildInwardReport,
  buildInventoryReport,
  buildOutwardReport,
  buildRequisitionReport,
} from '@/lib/reports/builders';

type ModuleKey = 'dashboard' | 'inventory' | 'inward' | 'outward' | 'requisition' | 'qc';

const MODULE_OPTIONS: Array<{ value: ModuleKey; label: string }> = [
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'inward', label: 'Inward Materials' },
  { value: 'outward', label: 'Outward Materials' },
  { value: 'requisition', label: 'Material Requisition' },
  { value: 'qc', label: 'QC Report' },
];

const LIST_STATUS_OPTIONS: Record<ModuleKey, Array<{ value: string; label: string }>> = {
  dashboard: [],
  inventory: [],
  inward: [
    { value: 'All', label: 'All Statuses' },
    { value: 'Active', label: 'Active' },
    { value: 'Expired', label: 'Expired' },
  ],
  outward: [
    { value: 'All', label: 'All Statuses' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Completed', label: 'Completed' },
  ],
  requisition: [
    { value: 'All', label: 'All Statuses' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Approved', label: 'Approved' },
    { value: 'Rejected', label: 'Rejected' },
    { value: 'Fulfilled', label: 'Fulfilled' },
    { value: 'Cancelled', label: 'Cancelled' },
  ],
  qc: [],
};

const SORT_OPTIONS = [
  { value: 'desc', label: 'Newest first' },
  { value: 'asc', label: 'Oldest first' },
];

interface GenerateReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GenerateReportDialog({ open, onOpenChange }: GenerateReportDialogProps) {
  const [module, setModule] = useState<ModuleKey>('dashboard');
  const [unitFilter, setUnitFilter] = useState<UnitFilter>('All Units');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [sort, setSort] = useState<'asc' | 'desc'>('desc');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [qcQrId, setQcQrId] = useState('');
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const showUnit = module === 'dashboard' || module === 'inventory' || module === 'inward';
  const showListFilters = module === 'inward' || module === 'outward' || module === 'requisition';
  const isQc = module === 'qc';

  // Dashboard data
  const dashboardSummary = useDashboardSummary({ unit: unitFilter });
  const dashboardActivity = useDashboardActivity({ unit: unitFilter });
  const dashboardTrend = useDashboardTrend({ unit: unitFilter });
  const dashboardTop = useDashboardTopMaterials({ unit: unitFilter });
  const alerts = useAlerts();

  // Inventory data
  const inventorySummary = useInventorySummary();
  const inventoryMaterials = useInventoryMaterials({ unit: unitFilter });
  const inventoryTrend = useInventoryTrend({ unit: unitFilter });
  const inventoryTop = useTopInventoryMaterials({ unit: unitFilter });

  // Inward data
  const inwardData = useInwardData({ unit: unitFilter });

  // Outward data
  const outwardData = useOutwardData();
  const outwardAnalytics = useOutwardAnalytics();
  const pendingRequisitions = useRequisitionList({ status: 'Pending' });

  // Requisition data
  const requisitionList = useRequisitionList();

  const loading = useMemo(() => {
    switch (module) {
      case 'dashboard':
        return (
          dashboardSummary.isLoading ||
          dashboardActivity.isLoading ||
          dashboardTrend.isLoading ||
          dashboardTop.isLoading ||
          alerts.isLoading
        );
      case 'inventory':
        return (
          inventorySummary.isLoading ||
          inventoryMaterials.isLoading ||
          inventoryTrend.isLoading ||
          inventoryTop.isLoading
        );
      case 'inward':
        return inwardData.isLoading;
      case 'outward':
        return outwardData.isLoading || outwardAnalytics.isLoading || pendingRequisitions.isLoading;
      case 'requisition':
        return requisitionList.isLoading;
      default:
        return false;
    }
  }, [
    module,
    dashboardSummary.isLoading,
    dashboardActivity.isLoading,
    dashboardTrend.isLoading,
    dashboardTop.isLoading,
    alerts.isLoading,
    inventorySummary.isLoading,
    inventoryMaterials.isLoading,
    inventoryTrend.isLoading,
    inventoryTop.isLoading,
    inwardData.isLoading,
    outwardData.isLoading,
    outwardAnalytics.isLoading,
    pendingRequisitions.isLoading,
    requisitionList.isLoading,
  ]);

  const handleModuleChange = (value: string) => {
    setModule(value as ModuleKey);
    setStatus('All');
    setSearch('');
    setSort('desc');
    setDateFrom('');
    setDateTo('');
    setQcQrId('');
  };

  const handleGenerate = async () => {
    try {
      setBusy(true);

      if (module === 'qc') {
        const qrId = qcQrId.trim();
        if (!qrId) {
          toast({
            title: 'QC Label required',
            description: 'Scan or enter the QC Label (FinalBatch QR, FB-...).',
            variant: 'destructive',
          });
          return;
        }

        const res = await api.post(
          '/reports/qc-traceability',
          { qrId, generatedBy: user?.name || user?.username || 'QC User' },
          { responseType: 'blob' }
        );

        const blob = new Blob([res.data as BlobPart], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `qc-traceability-${qrId.replace(/[^a-zA-Z0-9]+/g, '-')}-${new Date()
          .toISOString()
          .slice(0, 10)}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);

        queryClient.invalidateQueries({ queryKey: ['reports'] });
        toast({
          title: 'PDF export ready',
          description: 'Your download should start automatically.',
        });
        onOpenChange(false);
        return;
      }

      const listFilters = { search, status, sort, dateFrom, dateTo };

      let report;
      switch (module) {
        case 'dashboard':
          report = buildDashboardReport({
            summary: dashboardSummary.data,
            activity: dashboardActivity.data ?? [],
            trend: dashboardTrend.data ?? [],
            topMaterials: dashboardTop.data ?? [],
            alerts: alerts.data ?? [],
            unitFilter,
          });
          break;
        case 'inventory':
          report = buildInventoryReport({
            summary: inventorySummary.data,
            materials: inventoryMaterials.data ?? [],
            trend: inventoryTrend.data ?? [],
            topMaterials: inventoryTop.data ?? [],
            unitFilter,
          });
          break;
        case 'inward':
          report = buildInwardReport({
            data: inwardData.data ?? [],
            unitFilter,
            filters: listFilters,
          });
          break;
        case 'outward':
          report = buildOutwardReport({
            data: outwardData.data ?? [],
            requisitions: pendingRequisitions.data ?? [],
            stats: outwardAnalytics.data ?? { total: 0, pending: 0, completed: 0 },
            filters: listFilters,
          });
          break;
        case 'requisition':
          report = buildRequisitionReport({
            requisitions: requisitionList.data ?? [],
            filters: listFilters,
          });
          break;
        default:
          report = null;
      }

      if (!report) return;

      if (!report.tables || report.tables.every((t) => t.rows.length === 0)) {
        toast({
          title: 'Nothing to export',
          description: 'There is no data for the current filters.',
          variant: 'destructive',
        });
        return;
      }

      await exportReport(report, format);

      try {
        await api.post('/reports', {
          title: report.title,
          reportType:
            MODULE_OPTIONS.find((option) => option.value === module)?.label ??
            module,
          generatedBy: user?.name || user?.username || 'Unknown',
          format,
          fileName: report.fileName,
          payload: report,
        });
        queryClient.invalidateQueries({ queryKey: ['reports'] });
      } catch {
        // Persisting the history entry is best-effort; the download already succeeded.
      }

      toast({
        title: `${format === 'pdf' ? 'PDF' : 'Excel'} export ready`,
        description: 'Your download should start automatically.',
      });
      onOpenChange(false);
    } catch (error: any) {
      let description =
        error?.response?.data?.message ??
        error?.message ??
        'Please try again.';

      // The QC traceability endpoint returns a blob, so error bodies arrive as
      // a Blob and must be read before the server message can be shown.
      const data = error?.response?.data;
      if (data instanceof Blob) {
        try {
          const text = await data.text();
          const parsed = JSON.parse(text);
          description = parsed?.message ?? text ?? description;
        } catch {
          // keep the fallback description
        }
      } else if (typeof data === 'string') {
        try {
          const parsed = JSON.parse(data);
          description = parsed?.message ?? data;
        } catch {
          description = data;
        }
      }

      toast({
        title: 'Export failed',
        description,
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Generate Report</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-gray-700">Module</label>
            <Select value={module} onValueChange={handleModuleChange}>
              <SelectTrigger>
                <SelectValue placeholder="Select a module" />
              </SelectTrigger>
              <SelectContent>
                {MODULE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isQc && (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-gray-700">
                Scan QC Label (FinalBatch QR, e.g. FB-...)
              </label>
              <Input
                value={qcQrId}
                onChange={(e) => setQcQrId(e.target.value)}
                placeholder="Scan or enter the QC Label QR"
              />
              <p className="text-xs text-gray-500">
                Only QC Labels whose Batch Disposition completed successfully (QC PASS)
                can be exported. The report covers end-to-end traceability from inward
                to batch disposition.
              </p>
            </div>
          )}

          {showUnit && (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-gray-700">Unit</label>
              <Select
                value={unitFilter}
                onValueChange={(value) => setUnitFilter(value as UnitFilter)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All Units" />
                </SelectTrigger>
                <SelectContent>
                  {UNIT_FILTER_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {showListFilters && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700">Search</label>
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by material name / number"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-gray-700">Status</label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger>
                      <SelectValue placeholder="All Statuses" />
                    </SelectTrigger>
                    <SelectContent>
                      {LIST_STATUS_OPTIONS[module].map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-gray-700">Sort</label>
                  <Select
                    value={sort}
                    onValueChange={(value) => setSort(value as 'asc' | 'desc')}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Newest first" />
                    </SelectTrigger>
                    <SelectContent>
                      {SORT_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-gray-700">Date From</label>
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-gray-700">Date To</label>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          {!isQc && (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-gray-700">Format</label>
              <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormat('pdf')}
                className={`flex items-center justify-center gap-2 rounded-md border px-4 py-2.5 text-sm font-medium transition-colors ${
                  format === 'pdf'
                    ? 'border-red-500 bg-red-50 text-red-700'
                    : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                <FileText className="h-4 w-4" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => setFormat('excel')}
                className={`flex items-center justify-center gap-2 rounded-md border px-4 py-2.5 text-sm font-medium transition-colors ${
                  format === 'excel'
                    ? 'border-green-500 bg-green-50 text-green-700'
                    : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                <FileSpreadsheet className="h-4 w-4" />
                Excel
              </button>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={busy || loading}
            className="flex items-center gap-2 bg-blue-600 text-white hover:bg-blue-700"
          >
            {busy || loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            Generate & Download
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}