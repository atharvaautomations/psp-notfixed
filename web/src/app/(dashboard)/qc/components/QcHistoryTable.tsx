'use client';

import { Fragment, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  RefreshCw,
  Printer,
  ChevronRight,
  ChevronDown,
  FileText,
  Play,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableHeader,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import { qcApi, type QcInspectionHistoryItem } from '../services/qc.api';

interface Props {
  className?: string;
  onRetest?: (item: QcInspectionHistoryItem) => void;
  onCompleteInspection?: (qrId: string) => void;
}

interface AttemptGroup {
  key: string;
  finalBatch: QcInspectionHistoryItem['finalBatch'];
  attempts: QcInspectionHistoryItem[];
  draft?: QcInspectionHistoryItem;
  latest?: QcInspectionHistoryItem;
}

const resultOf = (item?: QcInspectionHistoryItem) =>
  item ? item.overallResult ?? item.status : undefined;

const isFailed = (item?: QcInspectionHistoryItem) => {
  const r = resultOf(item);
  return r === 'FAIL' || r === 'RETEST';
};

function statusBadge(status?: string, isDraft?: boolean) {
  if (isDraft) {
    return 'bg-amber-100 text-amber-800 border border-amber-200';
  }
  switch (status) {
    case 'PASS':
      return 'bg-green-100 text-green-800 border border-green-200';
    case 'FAIL':
      return 'bg-red-100 text-red-800 border border-red-200';
    case 'RETEST':
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    default:
      return 'bg-gray-100 text-gray-600 border border-gray-200';
  }
}

function attemptLabel(item: QcInspectionHistoryItem, position?: number) {
  if (typeof position === 'number') {
    return position <= 0 ? 'Initial' : `Retest ${position}`;
  }
  const attempt = item.attemptNumber ?? 1;
  return attempt <= 1 ? 'Initial' : `Retest ${attempt - 1}`;
}

export default function QcHistoryTable({
  className = '',
  onRetest,
  onCompleteInspection,
}: Props) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const pageSizeOptions = [10, 25, 50];
  const [selectedBatchAttempts, setSelectedBatchAttempts] =
    useState<QcInspectionHistoryItem[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [dialogExpanded, setDialogExpanded] = useState<Record<number, boolean>>(
    {}
  );

  const { data: retestLimitData } = useQuery({
    queryKey: ['qc-retest-limit'],
    queryFn: async () => (await qcApi.getRetestLimit()).data,
  });
  const retestLimit = retestLimitData?.limit ?? 1;

  const { data: inspections = [], isLoading } = useQuery({
    queryKey: ['qc-inspections'],
    queryFn: async () => (await qcApi.getInspections()).data,
  });

  const printMutation = useMutation({
    mutationFn: async (item: QcInspectionHistoryItem) =>
      await qcApi.printQcLabel({
        qrId: item.finalBatch.qrId,
        recipeCode: item.finalBatch.recipe.recipeCode,
        batchNumber: item.finalBatch.executionBatch.batchNumber,
        qcResult: resultOf(item) === 'PASS' ? 'PASS' : 'FAIL',
      }),
    onSuccess: () => {
      toast({ title: 'QC label printed successfully' });
      queryClient.invalidateQueries({ queryKey: ['qc-inspections'] });
    },
    onError: (err: any) => {
      toast({
        title: 'Unable to print QC label',
        description: err.response?.data?.message || 'Something went wrong.',
        variant: 'destructive',
      });
    },
  });

  const groups = useMemo<AttemptGroup[]>(() => {
    const map = new Map<string, AttemptGroup>();

    for (const item of inspections) {
      const key = String(item.finalBatch.id ?? item.finalBatch.qrId);
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          finalBatch: item.finalBatch,
          attempts: [],
        };
        map.set(key, group);
      }
      if (item.isDraft) {
        if (!group.draft) {
          group.draft = item;
        }
      } else {
        group.attempts.push(item);
      }
    }

    return Array.from(map.values())
      .map((group) => {
        group.attempts.sort((a, b) => {
          const na = a.attemptNumber ?? 1;
          const nb = b.attemptNumber ?? 1;
          if (na !== nb) return na - nb;
          const ta = a.testedAt ? new Date(a.testedAt).getTime() : 0;
          const tb = b.testedAt ? new Date(b.testedAt).getTime() : 0;
          if (ta !== tb) return ta - tb;
          return a.id - b.id;
        });
        group.latest = group.attempts[group.attempts.length - 1];
        return group;
      })
      .sort((a, b) => {
        const ta = new Date(
          a.latest?.testedAt ?? a.draft?.testedAt ?? 0
        ).getTime();
        const tb = new Date(
          b.latest?.testedAt ?? b.draft?.testedAt ?? 0
        ).getTime();
        return tb - ta;
      });
  }, [inspections]);

  const openDetail = (attempts: QcInspectionHistoryItem[]) => {
    setSelectedBatchAttempts(attempts);
    setDialogExpanded({});
    setDialogOpen(true);
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        Loading inspection history...
      </div>
    );
  }

  if (!groups.length) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        No QC inspection history found.
      </div>
    );
  }

  const totalPages = Math.ceil(groups.length / pageSize);
  const visibleGroups = groups.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className={className}>
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <Table>
          <TableHeader>
            <tr className="border-b border-gray-200 bg-gray-50/70 text-slate-700">
              <TableHead className="w-10" />
              <TableHead className="w-16 font-semibold">ID</TableHead>
              <TableHead className="font-semibold">Final Batch QR ID</TableHead>
              <TableHead className="font-semibold">Batch No.</TableHead>
              <TableHead className="font-semibold">Execution</TableHead>
              <TableHead className="font-semibold">Recipe</TableHead>
              <TableHead className="font-semibold">Attempts</TableHead>
              <TableHead className="font-semibold">Result</TableHead>
              <TableHead className="text-right font-semibold">Actions</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {visibleGroups.map((group) => {
              const display = group.latest ?? group.draft;
              const retestsUsed = Math.max(group.attempts.length - 1, 0);
              const pending = !group.latest && Boolean(group.draft);
              const canRetest =
                Boolean(group.latest) &&
                isFailed(group.latest) &&
                retestsUsed < retestLimit;
              const finalFailed =
                Boolean(group.latest) &&
                isFailed(group.latest) &&
                retestsUsed >= retestLimit;
              const passed = resultOf(group.latest) === 'PASS';
              const canExpand = group.attempts.length > 1;
              const isExpanded = Boolean(expanded[group.key]);

              return (
                <Fragment key={group.key}>
                  <TableRow
                    className="hover:bg-gray-50/50 cursor-pointer transition-colors"
                    onClick={() => openDetail(group.attempts)}
                  >
                    <TableCell className="px-2">
                      {canExpand ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpanded((prev) => ({
                              ...prev,
                              [group.key]: !prev[group.key],
                            }));
                          }}
                          className="rounded p-1 text-gray-500 hover:bg-gray-100"
                          title={isExpanded ? 'Hide attempts' : 'Show attempts'}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-gray-600">
                      #{display?.id}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium text-gray-800">
                      {group.finalBatch.qrId}
                    </TableCell>
                    <TableCell className="text-sm text-gray-700">
                      {group.finalBatch.executionBatch.batchNumber}
                    </TableCell>
                    <TableCell className="text-xs text-gray-600">
                      {group.finalBatch.executionBatch.execution.executionCode}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-gray-800">
                      {group.finalBatch.recipe.recipeCode}
                    </TableCell>
                    <TableCell className="text-xs text-gray-600">
                      {group.attempts.length > 0
                        ? `${group.attempts.length} (${retestsUsed} retest${
                            retestsUsed === 1 ? '' : 's'
                          })`
                        : '0'}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge(
                            resultOf(display),
                            display?.isDraft
                          )}`}
                        >
                          {display?.isDraft ? 'DRAFT' : resultOf(display) || '–'}
                        </span>
                        {pending && (
                          <span className="text-[10px] text-amber-700 font-medium">
                            Specification saved
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {pending && onCompleteInspection && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCompleteInspection(group.finalBatch.qrId);
                            }}
                            className="border-blue-400 bg-blue-50 text-blue-800 hover:bg-blue-100 hover:text-blue-900 font-medium text-xs h-8 gap-1.5 shadow-sm"
                            title="Complete inspection for this batch"
                          >
                            <Play className="h-3.5 w-3.5 text-blue-600" />
                            <span>Complete inspection</span>
                          </Button>
                        )}

                        {canRetest && onRetest && group.latest && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRetest(group.latest!);
                            }}
                            className="border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100 hover:text-amber-900 font-medium text-xs h-8 gap-1.5 shadow-sm"
                            title={`Retest this batch (${retestsUsed}/${retestLimit} used)`}
                          >
                            <RefreshCw className="h-3.5 w-3.5 text-amber-600" />
                            <span>
                              Retest ({retestsUsed}/{retestLimit})
                            </span>
                          </Button>
                        )}

                        {finalFailed && (
                          <span className="text-[11px] text-red-600 bg-red-50 border border-red-200 px-2 py-1 rounded font-medium">
                            Final Failed
                          </span>
                        )}

                        {(passed || finalFailed) && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (display) printMutation.mutate(display);
                              }}
                              disabled={printMutation.isPending}
                              className="text-xs h-8 gap-1 border-gray-200 text-gray-700 hover:bg-gray-100"
                              title="Print QC Label"
                            >
                              <Printer className="h-3.5 w-3.5 text-gray-500" />
                              <span>Print QR</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                window.location.href = `/batch-disposition?qrId=${encodeURIComponent(
                                  group.finalBatch.qrId
                                )}`;
                              }}
                              className="text-xs h-8 gap-1 border-gray-200 text-gray-700 hover:bg-gray-100"
                              title="Batch Disposition"
                            >
                              <FileText className="h-3.5 w-3.5 text-gray-500" />
                              <span>Batch Disposition</span>
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>

                  {isExpanded &&
                    group.attempts.map((attempt, attemptIndex) => (
                      <TableRow
                        key={`${group.key}-${attempt.id}`}
                        className="bg-slate-50/60 hover:bg-slate-100/70 cursor-pointer"
                        onClick={() => openDetail(group.attempts)}
                      >
                        <TableCell />
                        <TableCell className="font-mono text-xs text-gray-500">
                          #{attempt.id}
                        </TableCell>
                        <TableCell colSpan={3} className="text-xs text-gray-600">
                          <span className="inline-flex items-center gap-2">
                            <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
                            {attemptLabel(attempt, attemptIndex)}
                            <span className="text-gray-400">
                              {attempt.testedAt
                                ? new Date(attempt.testedAt).toLocaleString()
                                : ''}
                            </span>
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-gray-500">
                          {group.finalBatch.recipe.recipeCode}
                        </TableCell>
                        <TableCell />
                        <TableCell>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge(
                              resultOf(attempt)
                            )}`}
                          >
                            {resultOf(attempt) || '–'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right text-xs text-gray-500">
                          View details
                        </TableCell>
                      </TableRow>
                    ))}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="text-sm text-gray-600">
            Showing{' '}
            <span className="font-medium">{(page - 1) * pageSize + 1}</span> to{' '}
            <span className="font-medium">
              {Math.min(page * pageSize, groups.length)}
            </span>{' '}
            of <span className="font-medium">{groups.length}</span> batches
          </div>

          <div className="flex items-center gap-1">
            <label className="text-sm text-gray-600">Records per page:</label>
            <select
              className="border border-gray-300 rounded px-3 py-2 text-sm bg-white"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={page === p ? 'default' : 'outline'}
                onClick={() => setPage(p)}
              >
                {p}
              </Button>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={page === totalPages || totalPages === 0}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Inspection Detail Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl p-0 md:p-6 bg-white max-h-screen overflow-y-auto">
          <DialogHeader className="pb-4">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-lg font-bold text-gray-900">
                  Inspection Details
                </DialogTitle>
                <DialogDescription className="text-sm text-gray-500">
                  Final Batch: {selectedBatchAttempts[0]?.finalBatch.qrId}
                </DialogDescription>
              </div>
              {selectedBatchAttempts.length > 0 && (
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge(
                    resultOf(selectedBatchAttempts[selectedBatchAttempts.length - 1] ?? undefined),
                    selectedBatchAttempts[selectedBatchAttempts.length - 1]?.isDraft
                  )}`}
                >
                  {selectedBatchAttempts[selectedBatchAttempts.length - 1]?.isDraft
                    ? 'DRAFT'
                    : resultOf(selectedBatchAttempts[selectedBatchAttempts.length - 1] ?? undefined)}
                </span>
              )}
            </div>
          </DialogHeader>

          <div className="p-4 md:p-6 space-y-6">
            {/* Section 1: Batch Information (shown once) */}
            <section className="rounded-xl border border-gray-200 bg-white p-4 md:p-6">
              <div className="flex items-center gap-2 mb-3">
                <ChevronRight className="h-4 w-4 text-gray-400" />
                <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider">
                  Batch Information
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                    Final Batch QR ID
                  </p>
                  <p
                    className="mt-1 font-mono font-semibold text-gray-800 truncate"
                    title={selectedBatchAttempts[0]?.finalBatch.qrId}
                  >
                    {selectedBatchAttempts[0]?.finalBatch.qrId}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                    Batch Number
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {selectedBatchAttempts[0]?.finalBatch.executionBatch.batchNumber}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                    Execution Code
                  </p>
                  <p className="mt-1 font-mono text-gray-800">
                    {
                      selectedBatchAttempts[0]?.finalBatch.executionBatch.execution
                        .executionCode
                    }
                  </p>
                </div>
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                    Recipe Code
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {selectedBatchAttempts[0]?.finalBatch.recipe.recipeCode}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                    Recipe Name
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {selectedBatchAttempts[0]?.finalBatch.recipe.name || 'N/A'}
                  </p>
                </div>
              </div>
            </section>

            {/* Section 2+: One expandable section per inspection attempt */}
            {selectedBatchAttempts.map((inspection, idx) => {
              const isDialogExpanded = Boolean(dialogExpanded[idx]);
              const attemptNum = inspection.attemptNumber ?? idx + 1;
              const isInitial = attemptNum <= 1;
              const isDraft = Boolean(inspection.isDraft);
              const params = inspection.parameters ?? [];
              const enabledParams = params.filter((p: any) => p.isEnabled !== false);
              const retestAudits = inspection.retestAudits ?? [];

              return (
                <section
                  key={inspection.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 md:p-6"
                >
                  {/* Expandable header */}
                  <div
                    className="flex items-center justify-between mb-3 cursor-pointer"
                    onClick={() =>
                      setDialogExpanded((prev) => ({
                        ...prev,
                        [idx]: !prev[idx],
                      }))
                    }
                  >
                    <div className="flex items-center gap-2">
                      {isDialogExpanded ? (
                        <ChevronDown className="h-4 w-4 text-gray-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-gray-400" />
                      )}
                      <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider">
                        {isInitial ? 'Initial Inspection' : `Retest ${attemptNum - 1}`}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge(
                          resultOf(inspection),
                          isDraft
                        )}`}
                      >
                        {isDraft ? 'DRAFT' : resultOf(inspection) || '—'}
                      </span>
                      <span className="text-xs font-medium text-gray-500">
                        {isDialogExpanded ? 'Collapse' : 'Expand details'}
                      </span>
                    </div>
                  </div>

                  {isDialogExpanded && (
                    <div className="space-y-4">
                      {/* Inspection Information */}
                      <section className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <FileText className="h-4 w-4 text-gray-500" />
                          <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                            Inspection Information
                          </h4>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div className="rounded-lg border border-gray-100 bg-white p-3">
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                              Inspection ID
                            </p>
                            <p className="mt-1 font-mono font-semibold text-gray-800">
                              #{inspection.id}
                            </p>
                          </div>
                          <div className="rounded-lg border border-gray-100 bg-white p-3">
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                              Inspection Date & Time
                            </p>
                            <p className="mt-1 font-semibold text-gray-800">
                              {new Date(
                                inspection.testedAt || Date.now()
                              ).toLocaleString()}
                            </p>
                          </div>
                          <div className="rounded-lg border border-gray-100 bg-white p-3">
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                              Overall QC Result
                            </p>
                            <p className="mt-1 font-semibold text-gray-800">
                              {isDraft ? 'Pending completion' : resultOf(inspection) || '–'}
                            </p>
                          </div>
                          <div className="rounded-lg border border-gray-100 bg-white p-3">
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                              Inspection Type
                            </p>
                            <p className="mt-1 font-semibold text-gray-800">
                              {attemptLabel(inspection)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-gray-100 bg-white p-3">
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                              {isInitial ? 'QC Inspected by' : 'Retest Inspected by'}
                            </p>
                            <p className="mt-1 font-semibold text-gray-800">
                              {inspection.inspectedByName ||
                                inspection.inspectedBy?.name ||
                                '—'}
                            </p>
                          </div>
                          <div className="rounded-lg border border-gray-100 bg-white p-3">
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-tighter">
                              {isInitial ? 'QC Approved by' : 'Retest Approved by'}
                            </p>
                            <p className="mt-1 font-semibold text-gray-800">
                              {inspection.approvedByName || '—'}
                            </p>
                          </div>
                        </div>
                      </section>

                      {/* Test Parameter Details */}
                      <section className="rounded-xl border border-gray-100 bg-white p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-gray-500" />
                            <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                              Test Parameter Details
                            </h4>
                          </div>
                          <span className="text-xs font-medium text-gray-500">
                            {enabledParams.length} parameter(s) tested
                          </span>
                        </div>
                        {enabledParams.length > 0 ? (
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b border-gray-200 bg-gray-50/70 text-slate-700">
                                  <th className="px-4 py-3 text-left font-semibold">Test Parameter</th>
                                  <th className="px-4 py-3 text-left font-semibold">Test Method</th>
                                  <th className="px-4 py-3 text-left font-semibold">Unit</th>
                                  <th className="px-4 py-3 text-left font-semibold">Specification</th>
                                  <th className="px-4 py-3 text-left font-semibold">Actual Value</th>
                                  <th className="px-4 py-3 text-left font-semibold">Result</th>
                                  <th className="px-4 py-3 text-left font-semibold">Uploaded File</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-150">
                                {enabledParams.map((p: any) => {
                                  const bsParam = p.batchSpecificationParameter;
                                  const target =
                                    p.targetValue ?? bsParam?.targetValue ?? null;
                                  const tolerance = bsParam?.tolerance ?? null;
                                  const unit = p.unit || bsParam?.unit || '';
                                  return (
                                    <tr
                                      key={p.id}
                                      className="hover:bg-gray-50/50 transition-colors"
                                    >
                                      <td className="px-4 py-3 font-medium text-gray-800">
                                        {bsParam?.name || 'N/A'}
                                      </td>
                                      <td className="px-4 py-3 font-mono text-xs text-gray-500">
                                        {p.testMethod || bsParam?.testMethod || '—'}
                                      </td>
                                      <td className="px-4 py-3 text-gray-600">
                                        {unit || '—'}
                                      </td>
                                      <td className="px-4 py-3 text-gray-600">
                                        {p.specificationText ? (
                                          p.specificationText
                                        ) : target !== null &&
                                          target !== undefined ? (
                                          <>
                                            {target}
                                            {unit || ''}
                                            {tolerance !== null &&
                                            tolerance !== undefined ? (
                                              <>
                                                {' ±'}
                                                {tolerance}
                                                {bsParam?.toleranceType ===
                                                  'PERCENTAGE' && '%'}
                                              </>
                                            ) : null}
                                          </>
                                        ) : (
                                          <span className="text-gray-400">—</span>
                                        )}
                                      </td>
                                      <td className="px-4 py-3 font-medium text-gray-800">
                                        {p.actualValue !== null &&
                                        p.actualValue !== undefined &&
                                        p.actualValue !== '' ? (
                                          <span className="font-mono">
                                            {p.actualValue}
                                          </span>
                                        ) : (
                                          <span className="text-gray-400">—</span>
                                        )}
                                      </td>
                                      <td className="px-4 py-3">
                                        <span
                                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                                            p.result === 'PASS'
                                              ? 'bg-green-100 text-green-800 border-green-200'
                                              : p.result === 'FAIL'
                                                ? 'bg-red-100 text-red-800 border-red-200'
                                                : 'bg-gray-100 text-gray-600 border-gray-200'
                                          }`}
                                        >
                                          {p.result || '—'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3">
                                        {p.files && p.files.length > 0 ? (
                                          <span
                                            className="text-xs font-medium text-blue-600 truncate max-w-xs"
                                            title={p.files[0].fileName}
                                          >
                                            {p.files[0].fileName}
                                          </span>
                                        ) : (
                                          <span className="text-xs text-gray-400">—</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="rounded-lg border border-gray-100 bg-gray-50 p-6 text-center">
                            <p className="text-sm text-gray-500">
                              No parameter details available.
                            </p>
                          </div>
                        )}
                      </section>

                      {/* Retest Information */}
                      {retestAudits.length > 0 && (
                        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <FileText className="h-4 w-4 text-amber-500" />
                            <h4 className="text-sm font-semibold text-amber-700 uppercase tracking-wider">
                              Retest Information
                            </h4>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b border-amber-200 bg-amber-100/50 text-amber-900">
                                  <th className="px-4 py-3 text-left font-semibold">Date & Time</th>
                                  <th className="px-4 py-3 text-left font-semibold">Stage</th>
                                  <th className="px-4 py-3 text-left font-semibold">Deviation</th>
                                  <th className="px-4 py-3 text-left font-semibold">Reason</th>
                                  <th className="px-4 py-3 text-left font-semibold">Action Taken</th>
                                  <th className="px-4 py-3 text-left font-semibold">Approved By</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-amber-200">
                                {retestAudits.map((audit) => (
                                  <tr key={audit.id}>
                                    <td className="px-4 py-3 font-mono text-xs text-gray-600">
                                      {new Date(audit.dateTime).toLocaleString()}
                                    </td>
                                    <td className="px-4 py-3 text-gray-800">{audit.stage}</td>
                                    <td className="px-4 py-3 text-gray-600">{audit.deviation}</td>
                                    <td className="px-4 py-3 text-gray-600">{audit.reason}</td>
                                    <td className="px-4 py-3 text-gray-600">{audit.actionTaken}</td>
                                    <td className="px-4 py-3 font-medium text-gray-800">{audit.approvedBy}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </section>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          <DialogFooter className="border-t border-gray-100 pt-4">
            <Button
              onClick={() => setDialogOpen(false)}
              variant="outline"
              className="text-gray-600 hover:bg-gray-100"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}