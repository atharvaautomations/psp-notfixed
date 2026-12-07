'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Loader2,
  PlayCircle,
} from 'lucide-react';
import { Card } from '@/components/global';
import { Button } from '@/components/ui/button';
import { qcApi, type QcPendingExecution } from '../services/qc.api';

export default function QcPendingExecutions() {
  const router = useRouter();
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const { data, isLoading, isError } = useQuery({
    queryKey: ['qc-pending-executions'],
    queryFn: async () => (await qcApi.getPendingExecutions()).data,
  });

  const executions = useMemo(() => data ?? [], [data]);

  const toggle = useCallback((id: number) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const startQc = useCallback(
    (qrId: string) => {
      router.push(`/qc/inspection?qrId=${encodeURIComponent(qrId)}`);
    },
    [router]
  );

  const renderExecution = (execution: QcPendingExecution) => {
    const isOpen = Boolean(expanded[execution.id]);
    const pendingCount = execution.batches.filter(
      (batch) => batch.qcStatus === 'PENDING'
    ).length;

    return (
      <div
        key={execution.id}
        className="rounded-lg border border-gray-200 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => toggle(execution.id)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-gray-50"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
            {isOpen ? (
              <ChevronDown className="h-4 w-4 text-gray-500" />
            ) : (
              <ChevronRight className="h-4 w-4 text-gray-500" />
            )}
            {execution.executionCode}
          </span>
          <span className="text-xs text-gray-500">
            {execution.recipeCode ? `${execution.recipeCode} - ` : ''}
            {execution.recipeName ?? ''}
            {' · '}
            {pendingCount} pending of {execution.batches.length}
          </span>
        </button>

        {isOpen && (
          <div className="border-t border-gray-100 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <th className="px-4 py-2">Batch</th>
                  <th className="px-4 py-2">Final Batch QR</th>
                  <th className="px-4 py-2">QC Status</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {execution.batches.map((batch) => {
                  const created = batch.qcStatus === 'CREATED';
                  const completed = batch.qcStatus === 'COMPLETED';
                  return (
                    <tr key={batch.id} className="border-t border-gray-100">
                      <td className="px-4 py-2 font-medium text-gray-900">
                        Batch {batch.batchNumber}
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-gray-700">
                        {batch.qrId}
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            completed
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : created
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {completed
                            ? 'QC Completed'
                            : created
                            ? 'QC Created'
                            : 'QC Pending'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        {!created && !completed && (
                          <Button
                            size="sm"
                            onClick={() => startQc(batch.qrId)}
                            className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
                          >
                            <PlayCircle className="h-4 w-4" />
                            Start QC
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <Card className="border border-gray-200 p-6 bg-white shadow-sm">
      <div className="flex items-center gap-2">
        <ClipboardList className="h-5 w-5 text-amber-600" />
        <h3 className="text-lg font-semibold text-gray-900">
          Pending QC (Completed Executions)
        </h3>
      </div>
      <p className="text-sm text-gray-500 mt-0.5">
        Expand a completed execution to start QC for its batches. A batch shows
        QC Created once its QC Specification is saved, and the execution
        disappears from this list when every batch has one.
      </p>

      {isLoading && (
        <div className="mt-4 flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading completed executions...
        </div>
      )}

      {isError && (
        <p className="mt-4 text-sm text-red-600">
          Unable to load completed executions. Please refresh the page.
        </p>
      )}

      {!isLoading && !isError && executions.length === 0 && (
        <p className="mt-4 text-sm text-gray-500">
          No completed execution is waiting for QC.
        </p>
      )}

      {!isLoading && !isError && executions.length > 0 && (
        <div className="mt-4 space-y-3">
          {executions.map(renderExecution)}
        </div>
      )}
    </Card>
  );
}
