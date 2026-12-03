'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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

type ModuleKey = 'dashboard' | 'inventory' | 'inward' | 'outward' | 'requisition' | 'qc' | 'execution';

const MODULE_OPTIONS: Array<{ value: ModuleKey; label: string }> = [
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'inward', label: 'Inward Materials' },
  { value: 'outward', label: 'Outward Materials' },
  { value: 'requisition', label: 'Material Requisition' },
  { value: 'qc', label: 'QC Report' },
  { value: 'execution', label: 'Execution' },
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
  execution: [],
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

  // Execution report state
  const [executionQrId, setExecutionQrId] = useState('');
  const [executionScanning, setExecutionScanning] = useState(false);
  const [executionBatches, setExecutionBatches] = useState<Array<{ batchNumber: number; status: string; startedAt?: string; completedAt?: string }>>([]);
  const [reportScope, setReportScope] = useState<'all' | 'batch'>('all');
  const [selectedBatchNumber, setSelectedBatchNumber] = useState<number | null>(null);

  const showUnit = module === 'dashboard' || module === 'inventory' || module === 'inward';
  const showListFilters = module === 'inward' || module === 'outward' || module === 'requisition';
  const isQc = module === 'qc';
  const isExecution = module === 'execution';

  const showBatchSelection = isExecution && executionBatches.length > 0;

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

  // Execution data
  const { data: completedExecutions = [], isLoading: executionsLoading } = useQuery<
    Array<{
      executionCode: string;
      recipeCode: string | null;
      recipeName: string | null;
      totalBatches: number | null;
      status: string;
      mode: string;
      operatorName: string | null;
      createdAt: string;
      batchCount: number;
    }>
  >({
    queryKey: ['reports', 'executions', 'completed'],
    queryFn: async () => {
      const res = await api.get('/reports/executions');
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: isExecution,
  });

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
      case 'execution':
        return executionsLoading || executionScanning;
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
    executionsLoading,
    executionScanning,
  ]);

  // Fetch batches when an execution is selected from the dropdown
  useEffect(() => {
    const fetchBatches = async () => {
      const executionCode = executionQrId.trim();
      if (!executionCode || !isExecution) {
        setExecutionBatches([]);
        return;
      }

      setExecutionScanning(true);
      try {
        const res = await api.get(`/reports/execution/batches`, {
          params: { executionCode },
        });
        const data = res.data ?? {};
        setExecutionBatches(Array.isArray(data.batches) ? data.batches : []);
        if (!data.batches?.length) {
          toast({
            title: 'No batches found',
            description: `Execution "${executionCode}" has no batches.`,
            variant: 'destructive',
          });
        }
      } catch (error: any) {
        setExecutionBatches([]);
        let description =
          error?.response?.data?.message ??
          error?.message ??
          'Failed to load execution batches.';
        const errData = error?.response?.data;
        if (typeof errData === 'string') {
          try {
            const parsed = JSON.parse(errData);
            description = parsed?.message ?? errData;
          } catch {
            description = errData;
          }
        }
        toast({
          title: 'Invalid Execution Label',
          description,
          variant: 'destructive',
        });
      } finally {
        setExecutionScanning(false);
      }
    };

    fetchBatches();
  }, [executionQrId, isExecution]);

  const handleModuleChange = (value: string) => {
    setModule(value as ModuleKey);
    setStatus('All');
    setSearch('');
    setSort('desc');
    setDateFrom('');
    setDateTo('');
    setQcQrId('');
    setExecutionQrId('');
    setExecutionBatches([]);
    setReportScope('all');
    setSelectedBatchNumber(null);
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

      if (module === 'execution') {
        const executionCode = executionQrId.trim();
        if (!executionCode) {
          toast({
            title: 'Execution Label required',
            description: 'Scan or enter the Execution Label QR (e.g. EXE-...).',
            variant: 'destructive',
          });
          return;
        }

        const scope = reportScope === 'batch' ? selectedBatchNumber : null;

        const res = await api.post(
          '/reports/execution-traceability',
          {
            executionCode,
            generatedBy: user?.name || user?.username || 'QC User',
            reportScope: reportScope === 'batch' ? 'batch' : 'all',
            batchNumber: scope,
          },
          { responseType: 'blob' }
        );

        const blob = new Blob([res.data as BlobPart], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const stamp = new Date().toISOString().slice(0, 10);
        link.download = `execution-traceability-${executionCode.replace(/[^a-zA-Z0-9]+/g, '-')}${scope ? `-batch-${scope}` : ''}-${stamp}.pdf`;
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

          {isExecution && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700">
                  Select Completed Execution
                </label>
                <Select
                  value={executionQrId}
                  onValueChange={(value) => {
                    setExecutionQrId(value);
                    setExecutionBatches([]);
                    setReportScope('all');
                    setSelectedBatchNumber(null);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select an execution" />
                  </SelectTrigger>
                  <SelectContent>
                    {completedExecutions.length === 0 ? (
                      <div className="px-2 py-2 text-xs text-gray-400">
                        No completed executions available
                      </div>
                    ) : (
                      completedExecutions.map((execution) => (
                        <SelectItem
                          key={execution.executionCode}
                          value={execution.executionCode}
                        >
                          {execution.executionCode}
                          {execution.recipeCode && (
                            <>
                              - {execution.recipeCode}
                              {execution.recipeName && ` (${execution.recipeName})`}
                            </>
                          )}
                          {execution.totalBatches !== null && (
                            <>
                              • {execution.totalBatches} batch(es)
                            </>
                          )}
                          <span className="text-xs text-gray-500 block">
                            Created: {new Date(execution.createdAt).toLocaleDateString()}
                            {execution.operatorName ? ` | Operator: ${execution.operatorName}` : ''}
                          </span>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                {completedExecutions.length === 0 && (
                  <p className="text-xs text-gray-500">
                    No completed executions found. Complete an execution first
                    to generate its report.
                  </p>
                )}
              </div>

              {showBatchSelection && (
                <div className="flex flex-col gap-1.5 pt-3 border-t border-gray-100">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-gray-700">Batch</label>
                    <Select
                      value={
                        selectedBatchNumber === null
                          ? ''
                          : String(selectedBatchNumber)
                      }
                      onValueChange={(value) =>
                        setSelectedBatchNumber(value ? Number(value) : null)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a batch" />
                      </SelectTrigger>
                      <SelectContent>
                        {executionBatches.map((batch) => (
                          <SelectItem key={batch.batchNumber} value={String(batch.batchNumber)}>
                            Batch {batch.batchNumber} ({batch.status})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="text-sm font-medium text-gray-700">Report Scope</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        checked={reportScope === 'all'}
                        onChange={() => {
                          setReportScope('all');
                          setSelectedBatchNumber(null);
                        }}
                        className="h-4 w-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                      />
                      <span className="text-sm font-medium text-gray-700">
                        Full execution report (all batches)
                      </span>
                    </div>
                    {executionBatches.length > 1 && (
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          checked={reportScope === 'batch' && selectedBatchNumber !== null}
                          onChange={() => setReportScope('batch')}
                          className="h-4 w-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                        />
                        <span className="text-sm font-medium text-gray-700">
                          Selected batch only
                        </span>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-gray-500">
                    Choose <b>Full execution report</b> to include every batch in
                    this execution, or pick a single batch for its own report.
                  </p>
                </div>
              )}
            </>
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

          {!isQc && !isExecution && (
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