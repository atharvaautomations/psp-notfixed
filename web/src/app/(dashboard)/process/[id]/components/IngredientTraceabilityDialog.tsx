'use client';

import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Package,
  QrCode,
  Warehouse,
} from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useIngredientTraceability } from '@/hooks/useIngredientTraceability';

function formatDateTime(dateStr?: string | null) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { dateStyle: 'medium' });
}

function formatQty(value?: number | null) {
  if (value === null || value === undefined) return '—';
  return Number(value).toLocaleString(undefined, {
    maximumFractionDigits: 3,
  });
}

/**
 * Weighing stores the PLC weight in grams while the recipe quantity is kept in
 * the ingredient unit (KG), so the actual value is normalised before display.
 */
function actualInUnit(
  actual: number | null,
  expected: number,
  unit: string
) {
  if (actual === null || actual === undefined) return null;
  if (unit?.toUpperCase() === 'KG' && expected > 0 && actual >= expected * 100) {
    return actual / 1000;
  }
  return actual;
}

function Field({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p
        className={`mt-1 text-sm font-medium text-gray-900 ${
          mono ? 'font-mono text-xs' : ''
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export function IngredientTraceabilityDialog({
  executionId,
  ingredientId,
  onClose,
}: {
  executionId: number;
  ingredientId: number | null;
  onClose: () => void;
}) {
  const { data, isLoading, isError, error } = useIngredientTraceability(
    executionId,
    ingredientId
  );

  const actual = data
    ? actualInUnit(
        data.ingredient.actualQuantity,
        data.ingredient.expectedQuantity,
        data.ingredient.unit
      )
    : null;

  const deviation =
    data && actual !== null && data.ingredient.expectedQuantity > 0
      ? ((actual - data.ingredient.expectedQuantity) /
          data.ingredient.expectedQuantity) *
        100
      : null;

  return (
    <Dialog open={ingredientId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl bg-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-4 w-4 text-blue-600" />
            Ingredient Traceability
          </DialogTitle>

          <DialogDescription>
            {data
              ? `${data.ingredient.ingredientCode} - ${data.ingredient.ingredientName} · Batch ${data.batch.batchNumber}`
              : 'Inward, GRN and execution details for this ingredient.'}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading traceability...
          </div>
        ) : isError ? (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {(error as any)?.response?.data?.message ||
                'Unable to load traceability for this ingredient.'}
            </span>
          </div>
        ) : data ? (
          <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
            {/* Ingredient summary */}
            <div className="rounded-lg border bg-gray-50 p-4">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <Field label="Ingredient Code" value={data.ingredient.ingredientCode} mono />
                <Field label="Material" value={data.ingredient.materialName} />
                <Field
                  label={`Expected (${data.ingredient.unit})`}
                  value={formatQty(data.ingredient.expectedQuantity)}
                />
                <Field
                  label={`Weighed (${data.ingredient.unit})`}
                  value={formatQty(actual)}
                />
                <Field
                  label="Deviation"
                  value={
                    deviation === null
                      ? '—'
                      : `${deviation > 0 ? '+' : ''}${deviation.toFixed(1)}%`
                  }
                />
                <Field label="Ingredient QR" value={data.ingredient.qrId} mono />
                <Field label="Weighed At" value={formatDateTime(data.ingredient.weighedAt)} />
                <Field
                  label="Completed At"
                  value={formatDateTime(data.ingredient.completedAt)}
                />
              </div>
            </div>

            {/* Trace chain */}
            <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
              <div className="rounded-lg border p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
                  <Warehouse className="h-3.5 w-3.5" />
                  Inward
                </p>
                <p className="mt-1 text-sm font-semibold text-gray-900">
                  {data.inward.grnCount} GRN
                  {data.inward.grnCount === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-gray-500">
                  {formatQty(data.inward.allocatedQuantity)} {data.inward.unit}{' '}
                  allocated
                </p>
              </div>

              <ArrowRight className="hidden h-4 w-4 text-gray-400 md:block" />

              <div className="rounded-lg border p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
                  <QrCode className="h-3.5 w-3.5" />
                  Execution
                </p>
                <p className="mt-1 text-sm font-semibold text-gray-900">
                  {data.execution.executionCode}
                </p>
                <p className="text-xs text-gray-500">
                  Batch {data.batch.batchNumber} · Step {data.ingredient.stepSequence}{' '}
                  {data.ingredient.stepType}
                </p>
              </div>

              <ArrowRight className="hidden h-4 w-4 text-gray-400 md:block" />

              <div className="rounded-lg border p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Output
                </p>
                <p className="mt-1 font-mono text-xs text-gray-900">
                  {data.batch.finalBatchQr ?? data.batch.masterBatchQr ?? '—'}
                </p>
                <p className="text-xs text-gray-500">
                  {data.ingredient.batchType === 'MASTER_BATCH'
                    ? 'Master Batch'
                    : 'Final Batch'}
                </p>
              </div>
            </div>

            {/* GRN records */}
            <div>
              <div className="mb-2 flex items-end justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-gray-900">
                    Inward / GRN Records
                  </h4>
                  <p className="text-xs text-gray-500">
                    {data.inward.grnCount === 0
                      ? 'No inward lot found for this material.'
                      : `${formatQty(
                          data.inward.requiredQuantity
                        )} ${data.inward.unit} of ${data.inward.materialName} allocated across ${data.inward.grnCount} lot(s).`}
                  </p>
                </div>
              </div>

              {data.inward.grnCount === 0 ? (
                <div className="rounded-md border border-dashed p-4 text-sm text-gray-500">
                  No inward entries recorded for material "
                  {data.inward.materialName}".
                </div>
              ) : (
                <div className="space-y-2">
                  {data.inward.grns.map((grn) => (
                    <div
                      key={`${grn.inwardId}-${grn.grnNumber ?? ''}`}
                      className="rounded-lg border p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                            <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs text-blue-700">
                              {grn.grnNumber || 'GRN not recorded'}
                            </span>
                            {grn.supplierName}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            Inward Batch: {grn.inwardBatchNumber || '—'} · Inward #
                            {grn.inwardId}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-sm font-semibold text-gray-900">
                            {formatQty(grn.allocatedQuantity)} {grn.unit}
                          </p>
                          <p className="text-xs text-gray-500">used from this lot</p>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                        <Field label="GRN Date" value={formatDate(grn.grnDate)} />
                        <Field
                          label="Inward Qty"
                          value={`${formatQty(grn.inwardQuantity)} ${grn.unit}`}
                        />
                        <Field label="Mfg Date" value={formatDate(grn.mfgDate)} />
                        <Field label="Exp Date" value={formatDate(grn.expDate)} />
                      </div>

                      {grn.bags.length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs text-gray-500">
                            Bag QR codes ({grn.bags.length})
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {grn.bags.map((bag) => (
                              <span
                                key={bag.qrId}
                                title={`${bag.state}${
                                  bag.consumedAt
                                    ? ` · consumed ${formatDateTime(bag.consumedAt)}`
                                    : ''
                                }`}
                                className="rounded border bg-gray-50 px-2 py-0.5 font-mono text-[11px] text-gray-700"
                              >
                                {bag.qrId}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {data.inward.unallocatedQuantity > 0 && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {formatQty(data.inward.unallocatedQuantity)}{' '}
                  {data.inward.unit} could not be matched to an inward lot.
                </p>
              )}
            </div>

            {/* Execution context */}
            <div className="rounded-lg border p-4">
              <h4 className="mb-3 text-sm font-semibold text-gray-900">
                Execution Details
              </h4>

              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <Field label="Execution" value={data.execution.executionCode} mono />
                <Field
                  label="Recipe"
                  value={`${data.execution.recipeCode} v${data.execution.recipeVersion}`}
                />
                <Field
                  label="Operator"
                  value={data.execution.operatorName || '—'}
                />
                <Field
                  label="Production Batch"
                  value={data.execution.productionBatchNumber || '—'}
                />
                <Field
                  label="Batch Type"
                  value={
                    data.ingredient.batchType === 'MASTER_BATCH'
                      ? 'Master Batch'
                      : 'Final Batch'
                  }
                />
                <Field label="Step" value={`${data.ingredient.stepSequence} · ${data.ingredient.stepType}`} />
                <Field
                  label="Bin"
                  value={
                    data.bin
                      ? `${data.bin.binNumber} (${formatQty(
                          data.bin.currentQuantity
                        )} ${data.bin.unit} left)`
                      : '—'
                  }
                />
                <Field
                  label="Batch Completed"
                  value={formatDateTime(data.batch.completedAt)}
                />
              </div>
            </div>

            <p className="text-xs text-gray-400">
              GRN split is derived from inward lots using FIFO (earliest expiry
              first) allocation of the recipe quantity.
            </p>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
