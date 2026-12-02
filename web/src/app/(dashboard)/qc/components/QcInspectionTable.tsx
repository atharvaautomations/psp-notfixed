'use client';

import React, { useState, useEffect, useMemo, useImperativeHandle } from 'react';
import {
  Upload,
  FileText,
  X,
  AlertCircle,
  FileCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/use-toast';

import type {
  QcSpecificationParameter,
  QcInspectionParameterInputDto,
} from '../services/qc.api';

export interface RowData {
  batchSpecificationParameterId: number;
  name: string;
  unit: string;
  testMethod: string;
  targetValue?: number | null;
  tolerance?: number | null;
  toleranceType?: string | null;
  specificationText: string;
  isEnabled: boolean;
  isDependent: boolean;
  parentParameter?: string;
  actualValue: string;
  status: 'PASS' | 'FAIL' | 'RETEST' | '';
  file?: File | null;
  existingFileName?: string;
}

interface QcInspectionTableProps {
  specificationParameters: QcSpecificationParameter[];
  initialParameters?: QcInspectionParameterInputDto[];
  isRetest?: boolean;
  retestInspectionId?: number | null;
  isSubmitting?: boolean;
  mode?: 'inspection' | 'specification';
  lockSelection?: boolean;
  onSave: (
    parameters: QcInspectionParameterInputDto[],
    filesMap: Record<number, File>
  ) => void;
  onReset?: () => void;
  showSaveButton?: boolean;
  inspectedBy?: string;
  approvedBy?: string;
  onInspectedByChange?: (value: string) => void;
  onApprovedByChange?: (value: string) => void;
  getFormData?: () => {
    parameters: QcInspectionParameterInputDto[];
    filesMap: Record<number, File>;
  };
}

// Helper to identify Elongation parameter
export const isElongationParam = (name: string): boolean => {
  const n = name.toLowerCase();
  return n.includes('elongation');
};

// Helper to identify Rheometer parent parameter
export const isRheometerParent = (name: string): boolean => {
  const n = name.toLowerCase().trim();
  return n === 'rheometer';
};

function deriveRowStatus(
  actualValue: string,
  targetValue?: number | null,
  tolerance?: number | null,
  toleranceType?: string | null
): 'PASS' | 'FAIL' | '' {
  if (!actualValue || actualValue.trim() === '') return '';
  const actual = parseFloat(actualValue);
  if (Number.isNaN(actual)) return '';
  if (targetValue === undefined || targetValue === null) return '';

  if (tolerance === undefined || tolerance === null) {
    return actual === targetValue ? 'PASS' : 'FAIL';
  }

  const min =
    toleranceType === 'PERCENTAGE'
      ? targetValue * (1 - tolerance / 100)
      : targetValue - tolerance;
  const max =
    toleranceType === 'PERCENTAGE'
      ? targetValue * (1 + tolerance / 100)
      : targetValue + tolerance;

  return actual >= min && actual <= max ? 'PASS' : 'FAIL';
}

// Helper to identify the 4 Rheometer sub-parameters
export const isRheometerSubParam = (name: string): boolean => {
  const n = name.toLowerCase().trim();
  return (
    n === 'rheometer ml' ||
    n === 'rheometer mh' ||
    n === 'scorch time ts2' ||
    n === 'cure time tc90'
  );
};

const QcInspectionTable = React.forwardRef<{ getFormData: () => { parameters: QcInspectionParameterInputDto[]; filesMap: Record<number, File> } }, QcInspectionTableProps>(
  (
    {
      specificationParameters,
      initialParameters = [],
      isRetest = false,
      retestInspectionId = null,
      isSubmitting = false,
      mode = 'inspection',
      lockSelection = false,
      onSave,
      onReset,
      showSaveButton = true,
      inspectedBy = '',
      approvedBy = '',
      onInspectedByChange,
      onApprovedByChange,
      getFormData,
    },
    ref
  ) => {
  const [rows, setRows] = useState<RowData[]>([]);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

    // Sync rows whenever specificationParameters or initialParameters change
  useEffect(() => {
    if (!specificationParameters || specificationParameters.length === 0) {
      setRows([]);
      return;
    }

    // Check if Rheometer parent was enabled in initial parameters
    const rheometerParent = specificationParameters.find((p) =>
      isRheometerParent(p.name)
    );
    const initialRheometerEnabled = initialParameters.find(
      (p) => p.batchSpecificationParameterId === rheometerParent?.id
    )?.isEnabled ?? false;

    const newRows: RowData[] = specificationParameters.map((spec) => {
      const isDep = isRheometerSubParam(spec.name);

      const existing = initialParameters.find(
        (p) => p.batchSpecificationParameterId === spec.id
      );

      const initialActual =
        existing?.actualValue !== undefined && existing?.actualValue !== null
          ? String(existing.actualValue)
          : '';
      const derivedStatus = deriveRowStatus(
        initialActual,
        spec.targetValue ?? null,
        spec.tolerance ?? null,
        spec.toleranceType ?? null
      );

      // Determine initial enabled state:
      // During retest: use existing state from original inspection (locked)
      // During initial: Rheometer sub-params auto-enabled if Rheometer parent is enabled
      let isEnabled = false;
      if (existing) {
        isEnabled = existing.isEnabled ?? false;
      }
      if (isDep && !isRetest) {
        isEnabled = initialRheometerEnabled;
      }

      return {
        batchSpecificationParameterId: spec.id,
        name: spec.name,
        // In specification mode, all input fields start empty — no prefilled values from spec
        unit: mode === 'specification' ? '' : existing?.unit ?? '',
        testMethod: mode === 'specification' ? '' : existing?.testMethod ?? '',
        targetValue: mode === 'specification' ? undefined : spec.targetValue,
        tolerance: mode === 'specification' ? undefined : spec.tolerance,
        toleranceType: spec.toleranceType,
        specificationText: mode === 'specification' ? '' : existing?.specificationText ?? '',
        isEnabled,
        isDependent: isDep,
        parentParameter: isDep ? 'Rheometer' : undefined,
        actualValue: initialActual,
        status:
          derivedStatus ||
          (existing?.result === 'PASS' || existing?.result === 'FAIL'
            ? existing.result
            : ''),
        file: null,
      };
    });

    setRows(newRows);
  }, [specificationParameters, initialParameters]);

  useImperativeHandle(ref, () => ({
    getFormData: () => {
      const filesMap: Record<number, File> = {};
      rows.forEach((r) => {
        const isIncluded = (!r.isDependent || isRheometerEnabled) && r.isEnabled;
        if (isIncluded && r.file) {
          filesMap[r.batchSpecificationParameterId] = r.file;
        }
      });
      return {
        parameters: rows.map((r) => ({
          batchSpecificationParameterId: r.batchSpecificationParameterId,
          actualValue: r.actualValue !== undefined && r.actualValue !== '' ? r.actualValue : undefined,
          result: r.status || undefined,
          isEnabled: r.isEnabled,
          testMethod: r.testMethod !== undefined && r.testMethod !== '' ? r.testMethod : undefined,
          unit: r.unit !== undefined && r.unit !== '' ? r.unit : undefined,
          specificationText:
            r.specificationText !== undefined && r.specificationText !== ''
              ? r.specificationText
              : undefined,
          targetValue: r.targetValue ?? undefined,
          tolerance: r.tolerance ?? undefined,
          toleranceType: r.toleranceType ?? undefined,
        })),
        filesMap,
      };
    },
  }));

  // Is Rheometer parent currently enabled?
  const isRheometerEnabled = useMemo(() => {
    const rheometerRow = rows.find((r) => isRheometerParent(r.name));
    return Boolean(rheometerRow?.isEnabled);
  }, [rows]);

  // Toggle checkbox for a row
  const handleToggleSelect = (paramId: number, checked: boolean) => {
    // During retest or completion of a saved specification, selection is locked
    if (isRetest || lockSelection) return;

    setRows((prev) => {
      const targetRow = prev.find((r) => r.batchSpecificationParameterId === paramId);
      const isTogglingRheometer = targetRow && isRheometerParent(targetRow.name);

      return prev.map((row) => {
        if (row.batchSpecificationParameterId === paramId) {
          return { ...row, isEnabled: checked };
        }
        // When user enables/disables Rheometer parent, auto-enable/disable sub-params
        if (isTogglingRheometer && row.isDependent) {
          return {
            ...row,
            isEnabled: checked,
          };
        }
        return row;
      });
    });
  };

  // Update actual value and auto-derive the result from specification ± tolerance
  const handleActualValueChange = (paramId: number, val: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.batchSpecificationParameterId === paramId
          ? {
              ...row,
              actualValue: val,
              status: deriveRowStatus(
                val,
                row.targetValue,
                row.tolerance,
                row.toleranceType
              ),
            }
          : row
      )
    );
  };

  // Update Test Method input
  const handleTestMethodChange = (paramId: number, val: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.batchSpecificationParameterId === paramId
          ? { ...row, testMethod: val }
          : row
      )
    );
  };

  // Update Unit input
  const handleUnitChange = (paramId: number, val: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.batchSpecificationParameterId === paramId
          ? { ...row, unit: val }
          : row
      )
    );
  };

  // Update Target Value input (Specification column in specification mode)
  const handleTargetValueChange = (paramId: number, val: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.batchSpecificationParameterId === paramId
          ? { ...row, targetValue: val === '' ? undefined : Number(val) }
          : row
      )
    );
  };

  // Update Tolerance input
  const handleToleranceChange = (paramId: number, val: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.batchSpecificationParameterId === paramId
          ? { ...row, tolerance: val === '' ? undefined : Number(val) }
          : row
      )
    );
  };

  const handleFileChange = (paramId: number, file: File | null) => {
    if (file) {
      const allowedExts = ['pdf', 'jpg', 'jpeg', 'png'];
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (!ext || !allowedExts.includes(ext)) {
        toast({
          title: 'Invalid file format',
          description: 'Supported file types are PDF, JPG, JPEG, and PNG.',
          variant: 'destructive',
        });
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: 'File too large',
          description: 'Maximum file size is 10 MB.',
          variant: 'destructive',
        });
        return;
      }
    }

    setRows((prev) =>
      prev.map((row) =>
        row.batchSpecificationParameterId === paramId
          ? { ...row, file: file }
          : row
      )
    );
  };

  // Reset functionality
  const handleReset = () => {
    setResetDialogOpen(true);
  };

  const performReset = () => {
    setResetDialogOpen(false);
    // In retest/completion mode selection is locked, so keep the saved parameter set.
    const keepSelection = isRetest || lockSelection;
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        isEnabled: keepSelection ? row.isEnabled : false,
        actualValue: '',
        status: '',
        file: null,
      }))
    );
    if (onReset) onReset();
    toast({ title: 'Inspection table reset.' });
  };

  // Save / Submit functionality
  const handleSave = () => {
    // Only rows that are currently visible and enabled can be submitted
    const activeRows = rows.filter(
      (r) => (!r.isDependent || isRheometerEnabled) && r.isEnabled
    );

    // Validation 1: At least one parameter must be selected
    if (activeRows.length === 0) {
      toast({
        title: 'Validation Error',
        description: 'Please select at least one test parameter by checking its checkbox.',
        variant: 'destructive',
      });
      return;
    }

    // Validation 2: Each enabled row must have a valid actual value (inspection mode only)
    if (mode === 'inspection') {
      for (const row of activeRows) {
        // Skip Rheometer parent - it's a category header, not a measurable parameter
        if (isRheometerParent(row.name)) continue;

        if (!row.actualValue.trim()) {
          toast({
            title: 'Missing Input / Value',
            description: `Please enter an actual value for "${row.name}".`,
            variant: 'destructive',
          });
          return;
        }
      }
    }

    // Build payload only for active submitted parameters
    const submissionParameters: QcInspectionParameterInputDto[] = rows.map((r) => {
      const isIncluded = (!r.isDependent || isRheometerEnabled) && r.isEnabled;
      const actual =
        mode === 'inspection' && isIncluded && r.actualValue.trim()
          ? r.actualValue.trim()
          : undefined;
      return {
        batchSpecificationParameterId: r.batchSpecificationParameterId,
        ...(actual !== undefined ? { actualValue: actual } : {}),
        ...(actual !== undefined
          ? {
              result: deriveRowStatus(
                actual,
                r.targetValue,
                r.tolerance,
                r.toleranceType
              ) || undefined,
            }
          : {}),
        observations: undefined,
        isEnabled: isIncluded,
        testMethod: r.testMethod,
        unit: r.unit,
        specificationText: r.specificationText,
        targetValue: r.targetValue ?? undefined,
        tolerance: r.tolerance ?? undefined,
        toleranceType: r.toleranceType ?? undefined,
      };
    });

    // Build files map (inspection mode only)
    const filesMap: Record<number, File> = {};
    if (mode === 'inspection') {
      rows.forEach((r) => {
        const isIncluded = (!r.isDependent || isRheometerEnabled) && r.isEnabled;
        if (isIncluded && r.file) {
          filesMap[r.batchSpecificationParameterId] = r.file;
        }
      });
    }

    onSave(submissionParameters, filesMap);
  };

  if (!specificationParameters || specificationParameters.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center bg-gray-50">
        <AlertCircle className="mx-auto h-8 w-8 text-gray-400 mb-2" />
        <p className="text-gray-600 font-medium">
          No QC specification parameters configured for this recipe.
        </p>
        <p className="text-sm text-gray-400 mt-1">
          Please configure parameters in QC Specifications first.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Retest Banner if in retest mode */}
      {isRetest && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900 shadow-sm">
          <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
          <div className="text-sm">
            <span className="font-semibold">Retest Mode Active:</span> Editing QC Inspection #{retestInspectionId}.
            Please review and re-test the required parameters. Enter numeric actual values; the result is calculated from the specification and tolerance.
          </div>
        </div>
      )}

      {/* Section Heading */}
      <div className="border-b border-gray-100 pb-2">
        <h3 className="text-base font-semibold text-gray-900">
          {mode === 'specification'
            ? 'QC Specification – Define Test Parameters'
            : 'QC Inspection – Enter Actual Test Values'}
        </h3>
        <p className="mt-0.5 text-sm text-gray-500">
          {mode === 'specification'
            ? 'Select the test parameters you want to include and define their test method, unit, specification, and tolerance.'
            : 'Select the test parameters you want to enter values for and provide the required details.'}
        </p>
      </div>

      {/* Responsive Table Container */}
      <div className="overflow-x-auto rounded-xl border border-blue-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-blue-200 bg-[#EBF3FC] text-slate-800">
              <th className="w-16 px-4 py-3.5 text-center font-semibold border-r border-blue-100">
                Select
              </th>
              <th className="min-w-[180px] px-4 py-3.5 font-semibold border-r border-blue-100">
                Test Parameter
              </th>
              {mode === 'specification' ? (
                <>
                  <th className="min-w-[150px] px-4 py-3.5 font-semibold border-r border-blue-100">
                    Test Method
                  </th>
                  <th className="min-w-[120px] px-4 py-3.5 font-semibold border-r border-blue-100">
                    Unit
                  </th>
                  <th className="min-w-[150px] px-4 py-3.5 font-semibold border-r border-blue-100">
                    Specification
                  </th>
                  <th className="min-w-[120px] px-4 py-3.5 font-semibold border-r border-blue-100 text-center">
                    Tolerance
                  </th>
                </>
              ) : (
                <>
                  <th className="min-w-[150px] px-4 py-3.5 font-semibold border-r border-blue-100">
                    Test Method
                  </th>
                  <th className="min-w-[120px] px-4 py-3.5 font-semibold border-r border-blue-100">
                    Unit
                  </th>
                  <th className="min-w-[180px] px-4 py-3.5 font-semibold border-r border-blue-100">
                    Specification
                  </th>
                  <th className="min-w-[100px] px-4 py-3.5 font-semibold border-r border-blue-100 text-center">
                    Tolerance
                  </th>
                  <th className="min-w-[120px] px-4 py-3.5 font-semibold border-r border-blue-100">
                    Actual Value
                  </th>
                  <th className="min-w-[100px] px-4 py-3.5 font-semibold border-r border-blue-100">
                    Result
                  </th>
                  <th className="min-w-[180px] px-4 py-3.5 font-semibold">
                    Upload File
                  </th>
                </>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-150 bg-white">
            {rows.map((row) => {
              // If this is a dependent parameter and Rheometer is not enabled, DO NOT display it!
              if (row.isDependent && !isRheometerEnabled) {
                return null;
              }

              const fileInputId = `file-input-${row.batchSpecificationParameterId}`;
              const isEnabled = row.isEnabled;
              const isDependent = row.isDependent;
              const isRheometer = isRheometerParent(row.name);

              // Row background styling: yellow for Rheometer sub-parameters
              const rowBgClass = isRheometer
                ? 'bg-amber-50/40 hover:bg-amber-100/40'
                : isEnabled
                  ? 'bg-white hover:bg-blue-50/20'
                  : 'bg-gray-50/60 text-gray-400';

              return (
                <tr
                  key={row.batchSpecificationParameterId}
                  className={`transition-colors ${rowBgClass}`}
                >
                  {/* 1. Select Column */}
                  <td className="px-4 py-3.5 text-center border-r border-gray-100 align-middle">
                    <div className="flex items-center justify-center">
                      {/* Rheometer sub-parameters: no checkbox, auto-enabled via parent */}
                      {isDependent ? null : (
                        <Checkbox
                          id={`check-${row.batchSpecificationParameterId}`}
                          checked={isEnabled}
                          onCheckedChange={(checked) =>
                            handleToggleSelect(
                              row.batchSpecificationParameterId,
                              Boolean(checked)
                            )
                          }
                          disabled={isRetest || lockSelection}
                          className={`h-5 w-5 rounded border-gray-300 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600 ${
                            isRetest || lockSelection
                              ? 'cursor-not-allowed opacity-50'
                              : 'cursor-pointer'
                          }`}
                        />
                      )}
                    </div>
                  </td>

                  {/* 2. Test Parameter */}
                  <td className="px-4 py-3.5 border-r border-gray-100 align-middle">
                    <div className="flex items-center gap-1.5">
                      {isDependent && (
                        <span className="text-amber-600 font-bold">↳</span>
                      )}
                      <span
                        className={`font-medium ${
                          isDependent
                            ? 'text-amber-800'
                            : isEnabled
                              ? 'text-gray-900'
                              : 'text-gray-500'
                        }`}
                      >
                        {row.name}
                      </span>
                    </div>
                  </td>

                  {/* 3. Test Method */}
                  <td className="px-4 py-3.5 border-r border-gray-100 align-middle">
                    {isRheometer ? (
                      null
                    ) : mode === 'specification' ? (
                      <Input
                        type="text"
                        disabled={!isEnabled}
                        value={row.testMethod}
                        onChange={(e) =>
                          handleTestMethodChange(
                            row.batchSpecificationParameterId,
                            e.target.value
                          )
                        }
                        placeholder="Test method"
                        className={`h-9 w-full bg-white transition-all text-sm ${
                          isEnabled
                            ? 'border-gray-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                            : 'bg-gray-100/70 border-gray-200 text-gray-400 cursor-not-allowed placeholder:text-gray-300'
                        }`}
                      />
                    ) : (
                      <div className="flex items-center h-full">
                        <span className="text-xs text-gray-600">
                          {row.testMethod || '—'}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* 4. Unit */}
                  <td className="px-4 py-3.5 border-r border-gray-100 align-middle">
                    {isRheometer ? (
                      null
                    ) : mode === 'specification' ? (
                      <Input
                        type="text"
                        disabled={!isEnabled}
                        value={row.unit}
                        onChange={(e) =>
                          handleUnitChange(
                            row.batchSpecificationParameterId,
                            e.target.value
                          )
                        }
                        placeholder="Unit"
                        className={`h-9 w-full bg-white transition-all text-sm ${
                          isEnabled
                            ? 'border-gray-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                            : 'bg-gray-100/70 border-gray-200 text-gray-400 cursor-not-allowed placeholder:text-gray-300'
                        }`}
                      />
                    ) : (
                      <div className="flex items-center h-full">
                        <span className="text-xs text-gray-600">
                          {row.unit || '—'}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* 5. Specification */}
                  <td className="px-4 py-3.5 border-r border-gray-100 align-middle">
                    {isRheometer ? (
                      null
                    ) : mode === 'specification' ? (
                      <Input
                        type="number"
                        step="0.01"
                        disabled={!isEnabled}
                        value={
                          row.targetValue !== undefined
                            ? String(row.targetValue)
                            : ''
                        }
                        onChange={(e) => {
                          handleTargetValueChange(
                            row.batchSpecificationParameterId,
                            e.target.value
                          );
                        }}
                        placeholder="e.g. 60"
                        className={`h-9 w-full bg-white transition-all text-sm text-right ${
                          isEnabled
                            ? 'border-gray-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                            : 'bg-gray-100/70 border-gray-200 text-gray-400 cursor-not-allowed placeholder:text-gray-300'
                        }`}
                      />
                    ) : (
                      <div className="flex items-center h-full">
                        <span
                          className={`text-xs font-medium monospace ${
                            row.targetValue !== undefined && row.targetValue !== null
                              ? 'text-gray-900'
                              : 'text-gray-500'
                          }`}
                        >
                          {row.targetValue !== undefined && row.targetValue !== null
                            ? row.targetValue
                            : '—'}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* Tolerance (inspection mode - read-only) */}
                  {mode === 'inspection' && (
                    <td className="px-4 py-3.5 border-r border-gray-100 align-middle text-center">
                      {isRheometer ? (
                        null
                      ) : (
                        <div className="flex flex-col items-center">
                          <span
                            className={`text-xs font-medium monospace ${
                              row.tolerance !== undefined && row.tolerance !== null
                                ? 'text-gray-900'
                                : 'text-gray-500'
                            }`}
                          >
                            {row.tolerance !== undefined && row.tolerance !== null
                              ? `± ${row.tolerance}${
                                  row.toleranceType === 'PERCENTAGE' ? '%' : ''
                                }`
                              : '—'}
                          </span>
                          {row.targetValue !== undefined &&
                            row.targetValue !== null &&
                            row.tolerance !== undefined &&
                            row.tolerance !== null && (
                              <span className="text-[10px] text-gray-500">
                                {row.toleranceType === 'PERCENTAGE'
                                  ? `${(
                                      row.targetValue *
                                      (1 - row.tolerance / 100)
                                    ).toFixed(2)} to ${(
                                      row.targetValue *
                                      (1 + row.tolerance / 100)
                                    ).toFixed(2)}`
                                  : `${row.targetValue - row.tolerance} to ${
                                      row.targetValue + row.tolerance
                                    }`}
                              </span>
                            )}
                        </div>
                      )}
                    </td>
                  )}

                  {/* 6. Tolerence (specification mode only) */}
                  {mode === 'specification' && (
                    <td className="px-4 py-3.5 border-r border-gray-100 align-middle text-center">
                      {isRheometer ? (
                        null
                      ) : (
                        <Input
                          type="number"
                          step="0.01"
                          disabled={!isEnabled}
                          value={
                            row.tolerance !== undefined
                              ? String(row.tolerance)
                              : ''
                          }
                          onChange={(e) =>
                            handleToleranceChange(
                              row.batchSpecificationParameterId,
                              e.target.value
                            )
                          }
                          placeholder="0.00"
                          className={`h-9 w-full bg-white transition-all text-sm text-center ${
                            isEnabled
                              ? 'border-gray-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                              : 'bg-gray-100/70 border-gray-200 text-gray-400 cursor-not-allowed placeholder:text-gray-300'
                          }`}
                        />
                      )}
                    </td>
                  )}

                  {/* 6. Actual Value (inspection mode only) */}
                  {mode === 'inspection' && (
                    <td className="px-4 py-3.5 border-r border-gray-100 align-middle">
                      {isRheometer ? (
                        null
                      ) : (
                        <Input
                          type="number"
                          step="any"
                          inputMode="decimal"
                          disabled={!isEnabled}
                          value={row.actualValue}
                          onChange={(e) =>
                            handleActualValueChange(
                              row.batchSpecificationParameterId,
                              e.target.value
                            )
                          }
                          placeholder={
                            row.targetValue !== undefined && row.targetValue !== null
                              ? `e.g. ${row.targetValue}`
                              : 'Enter value'
                          }
                          className={`h-9 w-full bg-white transition-all text-sm font-medium ${
                            isEnabled
                              ? 'border-gray-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                              : 'bg-gray-100/70 border-gray-200 text-gray-400 cursor-not-allowed placeholder:text-gray-300'
                          }`}
                        />
                      )}
                    </td>
                  )}

                  {/* 7. Result (inspection mode only) */}
                  {mode === 'inspection' && (
                    <td className="px-4 py-3.5 border-r border-gray-100 align-middle">
                      {isRheometer ? (
                        null
                      ) : (
                        <div className={`text-xs font-semibold px-2 py-1.5 rounded ${
                          row.status === 'PASS'
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : row.status === 'FAIL'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : row.status === 'RETEST'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-gray-100 text-gray-400 border border-gray-200'
                        } w-full text-center`}>
                          {row.status || '—'}
                        </div>
                      )}
                    </td>
                  )}

                  {/* 8. Upload File (inspection mode only) */}
                  {mode === 'inspection' && (
                    <td className="px-4 py-3.5 align-middle">
                      {isRheometer ? (
                        null
                      ) : (
                        <>
                          <input
                            id={fileInputId}
                            type="file"
                            disabled={!isEnabled}
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0] || null;
                              handleFileChange(row.batchSpecificationParameterId, file);
                              e.target.value = '';
                            }}
                          />

                          {row.file ? (
                            <div className="flex items-center justify-between gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-blue-900 shadow-2xs">
                              <div className="flex items-center gap-1.5 overflow-hidden">
                                <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                                <span
                                  className="truncate max-w-[120px] font-medium"
                                  title={row.file.name}
                                >
                                  {row.file.name}
                                </span>
                              </div>
                              {isEnabled && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleFileChange(row.batchSpecificationParameterId, null)
                                  }
                                  className="rounded p-0.5 text-blue-500 hover:bg-blue-100 hover:text-red-600 transition-colors"
                                  title="Remove file"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <label
                              htmlFor={isEnabled ? fileInputId : undefined}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium shadow-xs transition-all ${
                                isEnabled
                                  ? 'cursor-pointer border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                                  : 'cursor-not-allowed border-gray-200 bg-gray-100/70 text-gray-400'
                              }`}
                            >
                              <Upload className="h-3.5 w-3.5 text-gray-400" />
                              <span>Choose File</span>
                            </label>
                          )}
                        </>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* QC Inspected by / Approved by (initial inspection only) */}
      {mode === 'inspection' && !isRetest && (
        <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-gray-700">
                QC Inspected by <span className="text-red-600">*</span>
              </Label>
              <Input
                type="text"
                value={inspectedBy}
                onChange={(e) => onInspectedByChange?.(e.target.value)}
                placeholder="Enter inspector name"
                className={`h-9 w-full bg-white text-sm border rounded ${
                  !inspectedBy.trim()
                    ? 'border-red-500 ring-1 ring-red-500'
                    : 'border-gray-300'
                }`}
              />
              {!inspectedBy.trim() && (
                <p className="text-xs text-red-600">Required</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-gray-700">
                QC Approved by <span className="text-red-600">*</span>
              </Label>
              <Input
                type="text"
                value={approvedBy}
                onChange={(e) => onApprovedByChange?.(e.target.value)}
                placeholder="Enter approver name"
                className={`h-9 w-full bg-white text-sm border rounded ${
                  !approvedBy.trim()
                    ? 'border-red-500 ring-1 ring-red-500'
                    : 'border-gray-300'
                }`}
              />
              {!approvedBy.trim() && (
                <p className="text-xs text-red-600">Required</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reset & Save Inspection Buttons */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={handleReset}
          disabled={isSubmitting}
          className="border-gray-300 text-gray-700 hover:bg-gray-100 hover:text-gray-900 gap-1.5"
        >
          <span>Reset</span>
        </Button>

        {showSaveButton && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={handleSave}
              disabled={isSubmitting}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 shadow-sm gap-2"
            >
              {isSubmitting ? (
                <span>Saving inspection...</span>
              ) : (
                <>
                  <FileCheck className="h-4 w-4" />
                  <span>{isRetest ? 'Save Retest' : mode === 'specification' ? 'Save Specification' : 'Save Inspection'}</span>
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={resetDialogOpen}
        title="Reset inspection?"
        description="This clears all entered actual values, results, and uploaded files."
        confirmLabel="Reset"
        destructive
        onConfirm={performReset}
        onOpenChange={setResetDialogOpen}
      />
    </div>
  );
});

QcInspectionTable.displayName = "QcInspectionTable";

export default QcInspectionTable;