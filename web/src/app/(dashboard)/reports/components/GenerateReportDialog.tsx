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
  buildHistoryReport,
  buildInwardReport,
  buildInventoryReport,
  buildOutwardReport,
  buildRequisitionReport,
  type ReportHistoryItem,
} from '@/lib/reports/builders';

type ModuleKey =
  | 'dashboard'
  | 'inventory'
  | 'inward'
  | 'outward'
  | 'requisition'
  | 'qc'
  | 'execution'
  | 'batch'
  | 'history';

const MODULE_OPTIONS: Array<{ value: ModuleKey; label: string }> = [
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'inward', label: 'Inward Materials' },
  { value: 'outward', label: 'Outward Materials' },
  { value: 'requisition', label: 'Material Requisition' },
  { value: 'qc', label: 'QC Report' },
  { value: 'execution', label: 'Execution' },
  { value: 'batch', label: 'Batch Report' },
  { value: 'history', label: 'History' },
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
  batch: [],
  history: [],
};

const SORT_OPTIONS = [
  { value: 'desc', label: 'Newest first' },
  { value: 'asc', label: 'Oldest first' },
];

type BatchParameterTable = 'MASTER' | 'FINAL';

type BatchParameterStatus = '' | 'PASS' | 'FAIL';

interface BatchParameterRow {
  key: string;
  table: BatchParameterTable;
  parameter: string;
  setValue: string;
  actualValue: string;
  status: BatchParameterStatus;
  selected: boolean;
  /** Value comes straight from the database and must stay read-only. */
  readOnly: boolean;
}

interface BatchReportDetails {
  executionCode: string;
  batchNumber: number;
  status: string;
  hasMasterBatch: boolean;
  hasFinalBatch: boolean;
  masterBatch: {
    qrId: string | null;
    batchWeight: number | null;
    unit: string;
    mixingTimeSeconds: number | null;
  } | null;
  finalBatch: {
    finalBatchNo: string | null;
    batchWeight: number | null;
    unit: string;
    mixingTimeSeconds: number | null;
  } | null;
}

function formatWeight(weight?: number | null, unit?: string | null) {
  if (weight === null || weight === undefined) return '';
  return unit ? `${weight} ${unit}` : String(weight);
}

function formatMixingTime(seconds?: number | null) {
  if (seconds === null || seconds === undefined) return '';
  const minutes = Math.round((seconds / 60) * 100) / 100;
  return `${minutes} min`;
}

function buildMasterBatchRows(details: BatchReportDetails | null): BatchParameterRow[] {
  if (!details?.hasMasterBatch) return [];
  const master = details.masterBatch;

  const row = (
    key: string,
    parameter: string,
    actualValue = ''
  ): BatchParameterRow => ({
    key: `master-${key}`,
    table: 'MASTER',
    parameter,
    setValue: '',
    actualValue,
    status: '',
    selected: false,
    readOnly: actualValue.trim() !== '',
  });

  return [
    row('kneaderId', 'Kneader ID'),
    row('batchWeight', 'Batch weight', formatWeight(master?.batchWeight, master?.unit)),
    row('rotorSpeed', 'Rotor Speed'),
    row('mixingTime', 'Mixing Time', formatMixingTime(master?.mixingTimeSeconds)),
    row('dumpTemperature', 'Dump Temperature'),
  ];
}

function buildFinalBatchRows(details: BatchReportDetails | null): BatchParameterRow[] {
  if (!details?.hasFinalBatch) return [];
  const final = details.finalBatch;

  const row = (
    key: string,
    parameter: string,
    actualValue = ''
  ): BatchParameterRow => ({
    key: `final-${key}`,
    table: 'FINAL',
    parameter,
    setValue: '',
    actualValue,
    status: '',
    selected: false,
    readOnly: actualValue.trim() !== '',
  });

  return [
    row('finalBatchNo', 'Final Batch No', final?.finalBatchNo ?? ''),
    row('mixingTime', 'Mixing Time', formatMixingTime(final?.mixingTimeSeconds)),
    row('finalTemperature', 'Final Temperature'),
    row(
      'finalBatchWeight',
      'Final Batch Weight',
      formatWeight(final?.batchWeight, final?.unit)
    ),
  ];
}

function BatchParameterTable({
  title,
  rows,
  onToggle,
  onChange,
}: {
  title: string;
  rows: BatchParameterRow[];
  onToggle: (key: string) => void;
  onChange: (key: string, patch: Partial<BatchParameterRow>) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <h4 className="text-sm font-semibold text-gray-900">{title}</h4>
      <div className="overflow-x-auto rounded-xl border border-blue-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-blue-200 bg-[#EBF3FC] text-slate-800">
              <th className="w-14 px-3 py-2.5 text-center font-semibold border-r border-blue-100">
                Select
              </th>
              <th className="min-w-[140px] px-3 py-2.5 font-semibold border-r border-blue-100">
                Parameters
              </th>
              <th className="min-w-[110px] px-3 py-2.5 font-semibold border-r border-blue-100">
                Set Value
              </th>
              <th className="min-w-[110px] px-3 py-2.5 font-semibold border-r border-blue-100">
                Actual Value
              </th>
              <th className="w-24 px-3 py-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {rows.map((row) => {
              const missingSetValue = row.selected && row.setValue.trim() === '';
              const missingActualValue =
                row.selected && !row.readOnly && row.actualValue.trim() === '';
              const missingStatus = row.selected && row.status === '';

              return (
              <tr
                key={row.key}
                className={row.selected ? 'bg-white' : 'bg-gray-50/60 text-gray-400'}
              >
                <td className="px-3 py-2.5 text-center border-r border-gray-100 align-middle">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={row.selected}
                    onClick={() => onToggle(row.key)}
                    title={
                      row.selected
                        ? 'Unselect this parameter'
                        : 'Select this parameter'
                    }
                    className={`mx-auto flex h-4 w-4 items-center justify-center rounded-full border-2 transition-colors ${
                      row.selected
                        ? 'border-blue-600 bg-blue-600'
                        : 'border-gray-300 bg-white hover:border-blue-400'
                    }`}
                  >
                    {row.selected && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                  </button>
                </td>
                <td className="px-3 py-2.5 border-r border-gray-100 align-middle">
                  <span
                    className={`font-medium ${
                      row.selected ? 'text-gray-900' : 'text-gray-500'
                    }`}
                  >
                    {row.parameter}
                  </span>
                </td>
                <td className="px-3 py-2.5 border-r border-gray-100 align-middle">
                  <Input
                    value={row.setValue}
                    disabled={!row.selected}
                    onChange={(e) => onChange(row.key, { setValue: e.target.value })}
                    placeholder="Set value"
                    className={`h-8 w-full text-xs ${
                      row.selected
                        ? missingSetValue
                          ? 'border-red-300 bg-white'
                          : 'border-gray-200 bg-white'
                        : 'border-gray-200 bg-gray-100/70 text-gray-400 cursor-not-allowed placeholder:text-gray-300'
                    }`}
                  />
                </td>
                <td className="px-3 py-2.5 border-r border-gray-100 align-middle">
                  <Input
                    value={row.actualValue}
                    disabled={!row.selected || row.readOnly}
                    readOnly={row.readOnly}
                    onChange={(e) => onChange(row.key, { actualValue: e.target.value })}
                    placeholder={row.readOnly ? 'From system' : 'Actual value'}
                    title={
                      row.readOnly
                        ? 'Value fetched from the system - cannot be edited'
                        : undefined
                    }
                    className={`h-8 w-full text-xs ${
                      row.readOnly
                        ? 'border-gray-200 bg-gray-100/70 text-gray-500 cursor-not-allowed'
                        : row.selected
                          ? missingActualValue
                            ? 'border-red-300 bg-white'
                            : 'border-gray-200 bg-white'
                          : 'border-gray-200 bg-gray-100/70 text-gray-400 cursor-not-allowed placeholder:text-gray-300'
                    }`}
                  />
                </td>
                <td className="px-3 py-2.5 align-middle">
                  <select
                    value={row.status}
                    disabled={!row.selected}
                    onChange={(e) =>
                      onChange(row.key, {
                        status: e.target.value as BatchParameterStatus,
                      })
                    }
                    className={`h-8 w-full rounded-md border px-2 text-xs font-medium ${
                      row.selected
                        ? missingStatus
                          ? 'border-red-300 bg-white text-gray-900'
                          : 'border-gray-200 bg-white text-gray-900'
                        : 'border-gray-200 bg-gray-100/70 text-gray-400 cursor-not-allowed'
                    }`}
                  >
                    <option value="">—</option>
                    <option value="PASS">Pass</option>
                    <option value="FAIL">Fail</option>
                  </select>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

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
  const [executionBatches, setExecutionBatches] = useState<Array<{ batchNumber: number; status: string; startedAt?: string; completedAt?: string; hasMasterBatch?: boolean; hasFinalBatch?: boolean }>>([]);
  const [selectedBatchNumber, setSelectedBatchNumber] = useState<number | null>(null);

  // Batch report state
  const [batchDetails, setBatchDetails] = useState<BatchReportDetails | null>(null);
  const [batchDetailsLoading, setBatchDetailsLoading] = useState(false);
  const [batchParameterRows, setBatchParameterRows] = useState<BatchParameterRow[]>([]);

  const showUnit = module === 'dashboard' || module === 'inventory' || module === 'inward';
  const showListFilters = module === 'inward' || module === 'outward' || module === 'requisition';
  const isQc = module === 'qc';
  const isExecution = module === 'execution';
  const isBatchReport = module === 'batch';
  const isHistory = module === 'history';
  const usesExecutionPicker = isExecution || isBatchReport;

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

  // Report history data
  const reportHistory = useQuery<ReportHistoryItem[]>({
    queryKey: ['reports'],
    queryFn: async () => {
      const res = await api.get('/reports');
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: isHistory,
  });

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
    enabled: usesExecutionPicker,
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
      case 'batch':
        return executionsLoading || executionScanning || batchDetailsLoading;
      case 'history':
        return reportHistory.isLoading;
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
    batchDetailsLoading,
    reportHistory.isLoading,
  ]);

  // Fetch batches when an execution is selected from the dropdown
  useEffect(() => {
    const fetchBatches = async () => {
      const executionCode = executionQrId.trim();
      if (!executionCode || !usesExecutionPicker) {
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
  }, [executionQrId, usesExecutionPicker]);

  // Load the selected batch values (weight, mixing time, final batch no) that
  // prefill the Batch Report parameter tables.
  useEffect(() => {
    const executionCode = executionQrId.trim();

    if (!isBatchReport || !executionCode || selectedBatchNumber === null) {
      setBatchDetails(null);
      setBatchParameterRows([]);
      setBatchDetailsLoading(false);
      return;
    }

    let cancelled = false;

    const loadBatchDetails = async () => {
      setBatchDetailsLoading(true);
      try {
        const res = await api.get('/reports/execution/batch', {
          params: { executionCode, batchNumber: selectedBatchNumber },
        });
        if (cancelled) return;

        const details = (res.data ?? null) as BatchReportDetails | null;
        setBatchDetails(details);
        setBatchParameterRows([
          ...buildMasterBatchRows(details),
          ...buildFinalBatchRows(details),
        ]);
      } catch (error: any) {
        if (cancelled) return;
        setBatchDetails(null);
        setBatchParameterRows([]);
        toast({
          title: 'Failed to load batch details',
          description:
            error?.response?.data?.message ??
            error?.message ??
            'Please try again.',
          variant: 'destructive',
        });
      } finally {
        if (!cancelled) setBatchDetailsLoading(false);
      }
    };

    loadBatchDetails();

    return () => {
      cancelled = true;
    };
  }, [isBatchReport, executionQrId, selectedBatchNumber]);

  const toggleBatchParameter = (key: string) => {
    setBatchParameterRows((prev) =>
      prev.map((row) =>
        row.key === key ? { ...row, selected: !row.selected } : row
      )
    );
  };

  const updateBatchParameter = (
    key: string,
    patch: Partial<BatchParameterRow>
  ) => {
    setBatchParameterRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  };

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
    setSelectedBatchNumber(null);
    setBatchDetails(null);
    setBatchParameterRows([]);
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

      if (module === 'execution' || module === 'batch') {
        const executionCode = executionQrId.trim();
        if (!executionCode) {
          toast({
            title: 'Execution Label required',
            description: 'Select a completed execution first.',
            variant: 'destructive',
          });
          return;
        }

        const isBatch = module === 'batch';
        if (isBatch && selectedBatchNumber === null) {
          toast({
            title: 'Batch required',
            description: 'Select the batch you want to report on.',
            variant: 'destructive',
          });
          return;
        }

        if (isBatch) {
          // Every checked parameter must be fully filled in before the report
          // can be produced. Actual values pulled from the system stay locked
          // and are already populated, so they are not required again.
          const incompleteRows = batchParameterRows.filter(
            (row) =>
              row.selected &&
              (row.setValue.trim() === '' ||
                row.status === '' ||
                (!row.readOnly && row.actualValue.trim() === ''))
          );

          if (incompleteRows.length > 0) {
            toast({
              title: 'Fill in the selected parameters',
              description: `Required values missing for: ${incompleteRows
                .map((row) => row.parameter)
                .join(', ')}.`,
              variant: 'destructive',
            });
            return;
          }
        }

        const selectedParameters = batchParameterRows
          .filter((row) => row.selected)
          .map((row) => ({
            table: row.table,
            parameter: row.parameter,
            setValue: row.setValue,
            actualValue: row.actualValue,
            status: row.status,
          }));

        const res = await api.post(
          '/reports/execution-traceability',
          {
            executionCode,
            generatedBy: user?.name || user?.username || 'QC User',
            reportScope: isBatch ? 'batch' : 'all',
            batchNumber: isBatch ? selectedBatchNumber : undefined,
            batchParameters: isBatch ? selectedParameters : undefined,
          },
          { responseType: 'blob' }
        );

        const blob = new Blob([res.data as BlobPart], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const stamp = new Date().toISOString().slice(0, 10);
        const safeCode = executionCode.replace(/[^a-zA-Z0-9]+/g, '-');
        link.download = isBatch
          ? `batch-report-${safeCode}-batch-${selectedBatchNumber}-${stamp}.pdf`
          : `execution-traceability-${safeCode}-${stamp}.pdf`;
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
      // Dashboard, inventory, inward, outward and requisition reports are
      // PDF only; the history report can be exported in either format.
      const exportFormat: ExportFormat = isHistory ? format : 'pdf';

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
        case 'history':
          report = buildHistoryReport({
            reports: reportHistory.data ?? [],
            dateFrom,
            dateTo,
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

      await exportReport(report, exportFormat);

      // A history export is itself built from the history, so it is not saved
      // back as a new report entry.
      if (!isHistory) {
        try {
          await api.post('/reports', {
            title: report.title,
            reportType:
              MODULE_OPTIONS.find((option) => option.value === module)?.label ??
              module,
            generatedBy: user?.name || user?.username || 'Unknown',
            format: exportFormat,
            fileName: report.fileName,
            payload: report,
          });
          queryClient.invalidateQueries({ queryKey: ['reports'] });
        } catch {
          // Persisting the history entry is best-effort; the download already succeeded.
        }
      }

      toast({
        title: `${exportFormat === 'pdf' ? 'PDF' : 'Excel'} export ready`,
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
      <DialogContent
        className={`bg-white ${isBatchReport ? 'max-w-4xl' : 'max-w-lg'}`}
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>Generate Report</DialogTitle>
        </DialogHeader>

        <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto py-2 pr-1">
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

          {usesExecutionPicker && (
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
                    setSelectedBatchNumber(null);
                    setBatchDetails(null);
                    setBatchParameterRows([]);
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

              {isBatchReport && executionQrId && (
                <div className="flex flex-col gap-1.5 pt-3 border-t border-gray-100">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-gray-700">
                      Select Batch
                    </label>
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

                  <p className="text-xs text-gray-500">
                    Select the batch you want to report on. The Master and Final
                    batch parameter tables appear below based on what this batch
                    contains.
                  </p>
                </div>
              )}

              {isBatchReport && selectedBatchNumber !== null && (
                <div className="flex flex-col gap-3 pt-3 border-t border-gray-100">
                  {batchDetails && (
                    <p className="text-xs text-gray-500">
                      Batch {batchDetails.batchNumber} • {batchDetails.status}
                      {batchDetails.hasMasterBatch ? ' • Master batch' : ''}
                      {batchDetails.hasFinalBatch ? ' • Final batch' : ''}
                    </p>
                  )}

                  {batchDetailsLoading && (
                    <p className="flex items-center gap-2 text-xs text-gray-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading batch details…
                    </p>
                  )}

                  {!batchDetailsLoading && batchParameterRows.length === 0 && (
                    <p className="text-xs text-gray-500">
                      No master or final batch records were found for this batch.
                    </p>
                  )}

                  {batchParameterRows.some((row) => row.table === 'MASTER') && (
                    <BatchParameterTable
                      title="Master Batch Parameters"
                      rows={batchParameterRows.filter(
                        (row) => row.table === 'MASTER'
                      )}
                      onToggle={toggleBatchParameter}
                      onChange={updateBatchParameter}
                    />
                  )}

                  {batchParameterRows.some((row) => row.table === 'FINAL') && (
                    <BatchParameterTable
                      title="Final Batch Parameters"
                      rows={batchParameterRows.filter(
                        (row) => row.table === 'FINAL'
                      )}
                      onToggle={toggleBatchParameter}
                      onChange={updateBatchParameter}
                    />
                  )}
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

          {isHistory && (
            <>
              <p className="text-xs text-gray-500">
                Export the generated report history for the selected date range
                as PDF or Excel.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-gray-700">From</label>
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-gray-700">To</label>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          {isHistory && (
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

          {!isQc && !isExecution && !isBatchReport && !isHistory && (
            <p className="text-xs text-gray-500">
              This report is downloaded as PDF only.
            </p>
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