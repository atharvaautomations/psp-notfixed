'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FileCheck, FileText, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  qcApi,
  type QcInspectionParameterInputDto,
  type ScanQcResponse,
  type SaveLabelInfoDto,
  type QcSpecificationParameter,
  type InspectionPayload,
  type QcUploadedFileMeta,
} from '../services/qc.api';
import QcInspectionTable from '../components/QcInspectionTable';
import { RetestAuditTable, type RetestAuditData } from '../components/RetestAuditTable';

export default function QcInspectionWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  const qrId = searchParams.get('qrId') ?? '';
  const retestId = searchParams.get('retestId');
  const isRetest = retestId !== null;

  const [batch, setBatch] = useState<ScanQcResponse | null>(null);
  const [formParameters, setFormParameters] = useState<QcInspectionParameterInputDto[]>([]);
  const [labelInfoDialog, setLabelInfoDialog] = useState(false);
  const [labelInfo, setLabelInfo] = useState<SaveLabelInfoDto | null>(null);
  const [retestAuditData, setRetestAuditData] = useState<RetestAuditData | null>(null);
  const [retestAuditComplete, setRetestAuditComplete] = useState(false);
  const [inspectedBy, setInspectedBy] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);

  // Track initialization to prevent re-initialization loops
  const initializedRef = useRef(false);
  const retestInitializedRef = useRef(false);
  const qcTableRef = useRef<any>(null);
  // Inspection payload held until the QC Label Information form is submitted,
  // so cancelling the form discards the inspection instead of saving it.
  const pendingInspectionRef = useRef<InspectionPayload | null>(null);

  // Stable mutation handlers
  const handleScanSuccess = useCallback((data: ScanQcResponse) => {
    setBatch(data);
    setLoading(false);
  }, []);

  const handleScanError = useCallback((err: { response?: { data?: { message?: string } } }) => {
    toast({
      title: 'Unable to load batch',
      description: err.response?.data?.message || 'Something went wrong.',
      variant: 'destructive',
    });
    setLoading(false);
  }, []);

  const scanOptions = useMemo(() => ({
    mutationFn: async (value: string) => (await qcApi.scanQr(value)).data,
    onSuccess: handleScanSuccess,
    onError: handleScanError,
  }), [handleScanSuccess, handleScanError]);

  const scanMutation = useMutation(scanOptions);
  const scanMutationRef = useRef(scanMutation);

  // Keep ref updated
  scanMutationRef.current = scanMutation;

  const handleInspectionError = useCallback((err: { response?: { data?: { message?: string } } }) => {
    toast({
      title: 'Unable to save inspection',
      description: err.response?.data?.message || 'Something went wrong.',
      variant: 'destructive',
    });
  }, []);

  // Creation is triggered explicitly by the save handlers (not via onSuccess)
  // so the inspection is only persisted once the QC Label form is completed.
  const createInspectionOptions = useMemo(() => ({
    mutationFn: async (payload: InspectionPayload) =>
      (await qcApi.createInspection(payload)).data,
  }), []);

  const createInspection = useMutation(createInspectionOptions);
  const createInspectionRef = useRef(createInspection);
  createInspectionRef.current = createInspection;

  const handleSaveSpecificationSuccess = useCallback(() => {
    toast({ title: 'QC Specification saved. Complete the inspection from history.' });
    queryClient.invalidateQueries({ queryKey: ['qc-inspections'] });
    router.push('/qc');
  }, [queryClient, router]);

  const handleSaveSpecificationError = useCallback((err: { response?: { data?: { message?: string } } }) => {
    toast({
      title: 'Unable to save specification',
      description: err.response?.data?.message || 'Something went wrong.',
      variant: 'destructive',
    });
  }, []);

  const saveSpecificationMutation = useMutation({
    mutationFn: async (payload: Parameters<typeof qcApi.saveSpecificationDraft>[0]) =>
      (await qcApi.saveSpecificationDraft(payload)).data,
    onSuccess: handleSaveSpecificationSuccess,
    onError: handleSaveSpecificationError,
  });

  const handleLabelInfoSuccess = useCallback(() => {
    toast({ title: 'QC Label Information saved successfully' });
  }, []);

  const handleLabelInfoError = useCallback((err: { response?: { data?: { message?: string } } }) => {
    toast({
      title: 'Unable to save label information',
      description: err.response?.data?.message || 'Something went wrong.',
      variant: 'destructive',
    });
  }, []);

  const saveLabelInfoOptions = useMemo(() => ({
    mutationFn: async (data: SaveLabelInfoDto) =>
      (await qcApi.saveLabelInfo(data)).data,
    onSuccess: handleLabelInfoSuccess,
    onError: handleLabelInfoError,
  }), [handleLabelInfoSuccess, handleLabelInfoError]);

  const saveLabelInfoMutation = useMutation(saveLabelInfoOptions);

  // Scan batch on mount (only once, using ref to avoid scanMutation dependency)
  useEffect(() => {
    if (qrId && !initializedRef.current) {
      initializedRef.current = true;
      setLoading(true);
      scanMutationRef.current.mutate(qrId);
    }
  }, [qrId]);

  const specificationParameters = useMemo<QcSpecificationParameter[]>(() => {
    const batchSpecParams = batch?.batchSpecification?.parameters;
    if (batchSpecParams && batchSpecParams.length > 0) {
      return batchSpecParams.map((p) => ({
        id: p.id,
        specificationId: p.specificationParameterId,
        name: p.name,
        testMethod: p.testMethod ?? undefined,
        unit: p.unit ?? undefined,
        targetValue: p.targetValue ?? undefined,
        tolerance: p.tolerance ?? undefined,
        toleranceType: p.toleranceType ?? undefined,
        displayOrder: p.displayOrder,
        isEnabled: p.isEnabled,
        isDependentOnElongation: p.isDependentOnElongation ?? false,
      }));
    }
    return batch?.specification?.parameters ?? [];
  }, [batch]);

  // Initial inspection: prefill from the saved specification draft (if any).
  // Until a specification is saved, all rows start disabled.
  useEffect(() => {
    if (!batch || isRetest) return;

    const draftParams = batch.draftInspection?.parameters ?? [];
    setFormParameters(
      specificationParameters.map((p) => {
        const draft = draftParams.find(
          (d) => d.batchSpecificationParameterId === p.id
        );
        return {
          batchSpecificationParameterId: p.id,
          testMethod: draft?.testMethod ?? p.testMethod ?? undefined,
          unit: draft?.unit ?? p.unit ?? undefined,
          specificationText: draft?.specificationText ?? undefined,
          isEnabled: draft?.isEnabled ?? false,
          actualValue: undefined,
          result: undefined,
        };
      })
    );
  }, [batch, isRetest, specificationParameters]);

  // Retest: prefill enabled parameters from the previous inspection attempt.
  useEffect(() => {
    if (!batch || !isRetest || !retestId || retestInitializedRef.current) return;
    retestInitializedRef.current = true;

    const loadPreviousAttempt = async () => {
      try {
        const res = await qcApi.getInspectionById(Number(retestId));
        const params = res.data?.parameters ?? [];

        const byId = new Map<number, (typeof params)[number]>();
        params.forEach((p) => {
          if (p.batchSpecificationParameterId != null) {
            byId.set(p.batchSpecificationParameterId, p);
          }
        });
        // Legacy attempts were saved before parameters were linked to the batch
        // specification snapshot; align those rows to the snapshot by position.
        const legacy = params.filter((p) => p.batchSpecificationParameterId == null);
        const aligned = new Map<number, (typeof params)[number]>();
        if (byId.size === 0 && legacy.length > 0) {
          specificationParameters.forEach((spec, index) => {
            if (legacy[index]) aligned.set(spec.id, legacy[index]);
          });
        }

        setFormParameters(
          specificationParameters.map((spec) => {
            const prev = byId.get(spec.id) ?? aligned.get(spec.id);
            return {
              batchSpecificationParameterId: spec.id,
              isEnabled: prev?.isEnabled ?? false,
              testMethod: prev?.testMethod ?? spec.testMethod ?? undefined,
              unit: prev?.unit ?? spec.unit ?? undefined,
              specificationText: prev?.specificationText ?? undefined,
              actualValue: undefined,
              result: undefined,
            };
          })
        );
      } catch (err) {
        console.warn('Failed to fetch previous inspection parameters:', err);
        // Fallback: enable every parameter from the batch specification
        setFormParameters(
          specificationParameters.map((p) => ({
            batchSpecificationParameterId: p.id,
            isEnabled: true,
            testMethod: p.testMethod ?? undefined,
            unit: p.unit ?? undefined,
            actualValue: undefined,
            result: undefined,
          }))
        );
      }
    };

    loadPreviousAttempt();
  }, [batch, isRetest, retestId, specificationParameters]);

  const handleBack = useCallback(() => {
    router.push('/qc');
  }, [router]);

  const handleRetestAuditDataChange = useCallback((data: RetestAuditData) => {
    setRetestAuditData(data);
  }, []);

  const uploadFilesForInspection = useCallback(
    async (filesMap: Record<number, File>): Promise<Record<number, QcUploadedFileMeta>> => {
      const entries = Object.entries(filesMap);
      if (entries.length === 0) return {};

      const uploaded: Record<number, QcUploadedFileMeta> = {};
      for (const [paramIdStr, file] of entries) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await qcApi.uploadFile(formData);
        uploaded[Number(paramIdStr)] = res.data;
      }
      return uploaded;
    },
    []
  );

  const handleSaveInspection = useCallback(
    async (
      parameters: QcInspectionParameterInputDto[],
      filesMap: Record<number, File>
    ) => {
      if (!batch) return;

      // QC Inspected by / QC Approved by are mandatory for every inspection.
      if (!inspectedBy.trim() || !approvedBy.trim()) {
        toast({
          title: 'Missing Sign-off',
          description: isRetest
            ? 'Retest Inspected by and Retest Approved by are mandatory before saving.'
            : 'QC Inspected by and QC Approved by are mandatory before saving.',
          variant: 'destructive',
        });
        return;
      }

      // During retest, audit details are mandatory
      if (isRetest) {
        const d = retestAuditData;
        if (
          !d ||
          !d.dateTime ||
          !d.stage ||
          !d.deviation ||
          !d.reason ||
          !d.actionTaken ||
          !d.approvedBy
        ) {
          toast({
            title: 'Missing Retest Audit Details',
            description: 'All retest audit fields are mandatory before saving.',
            variant: 'destructive',
          });
          return;
        }
      }

      let uploadedFiles: Record<number, QcUploadedFileMeta> = {};
      if (Object.keys(filesMap).length > 0) {
        setUploading(true);
        try {
          uploadedFiles = await uploadFilesForInspection(filesMap);
        } catch (err: any) {
          toast({
            title: 'Unable to upload attachment',
            description: err.response?.data?.message || 'File upload failed. Please retry.',
            variant: 'destructive',
          });
          return;
        } finally {
          setUploading(false);
        }
      }

      const payload: InspectionPayload = {
        finalBatchId: batch.finalBatchId,
        parameters: parameters.map((p) => {
          const file = uploadedFiles[p.batchSpecificationParameterId];
          return file ? { ...p, files: [file] } : p;
        }),
        inspectionId: isRetest && retestId ? Number(retestId) : undefined,
        inspectedByName: inspectedBy.trim(),
        approvedByName: approvedBy.trim(),
        correctiveAction:
          isRetest && retestAuditData ? { ...retestAuditData } : undefined,
      };

      // Mirror the backend overall-result logic to decide whether the QC Label
      // Information form is required (retests always require it).
      const results = parameters
        .filter((p) => p.isEnabled !== false && p.result)
        .map((p) => p.result as string);
      let overall: 'PASS' | 'FAIL' | 'RETEST';
      if (results.length === 0) overall = 'FAIL';
      else if (results.some((r) => r === 'FAIL')) overall = 'FAIL';
      else if (results.some((r) => r === 'RETEST')) overall = 'RETEST';
      else overall = 'PASS';

      const needsLabelInfo = isRetest || overall === 'PASS';

      // Defer saving: hold the payload and open the label form first. The
      // inspection is only persisted when that form is submitted; cancelling
      // discards it.
      if (needsLabelInfo && batch) {
        pendingInspectionRef.current = payload;
        setLabelInfo({
          finalBatchId: batch.finalBatchId,
          qcInspectionId: undefined,
          customerName: '',
          partName: '',
          partNumber: '',
          expiryDate: '',
          compoundName: '',
          qcStatus: overall,
        });
        setLabelInfoDialog(true);
        return;
      }

      // No label form needed (e.g. an initial FAIL): save immediately.
      try {
        await createInspectionRef.current.mutateAsync(payload);
        toast({ title: 'Inspection saved successfully' });
        queryClient.invalidateQueries({ queryKey: ['qc-inspections'] });
        queryClient.invalidateQueries({ queryKey: ['qc-retest-limit'] });
        router.push('/qc');
      } catch (err) {
        handleInspectionError(err as any);
      }
    },
    [batch, isRetest, retestId, retestAuditData, inspectedBy, approvedBy, uploadFilesForInspection, queryClient, router, handleInspectionError]
  );

  const handleSaveSpecification = useCallback(
    (parameters: QcInspectionParameterInputDto[]) => {
      if (!batch) return;

      saveSpecificationMutation.mutate({
        finalBatchId: batch.finalBatchId,
        parameters: parameters.map((p) => ({
          batchSpecificationParameterId: p.batchSpecificationParameterId,
          testMethod: p.testMethod,
          unit: p.unit,
          targetValue: p.targetValue ?? null,
          tolerance: p.tolerance ?? null,
          toleranceType: p.toleranceType ?? null,
          specificationText: p.specificationText ?? null,
          isEnabled: p.isEnabled,
        })),
      });
    },
    [batch, saveSpecificationMutation]
  );

  const handleSaveLabelInfo = useCallback(async () => {
    if (!labelInfo || !batch) return;

    // Validate all mandatory fields
    if (!labelInfo.customerName?.trim() || !labelInfo.partName?.trim() || !labelInfo.partNumber?.trim() || !labelInfo.expiryDate || !labelInfo.compoundName?.trim()) {
      toast({
        title: 'Missing Label Information',
        description: 'All fields are required: Customer Name, Part Name, Part Number, Expiry Date, Compound Name.',
        variant: 'destructive',
      });
      return;
    }

    // The inspection is only persisted now, after the label form is filled.
    const payload = pendingInspectionRef.current;
    if (!payload) {
      toast({
        title: 'Missing inspection',
        description: 'The inspection could not be saved. Please re-enter the test values.',
        variant: 'destructive',
      });
      return;
    }

    let created;
    try {
      created = await createInspectionRef.current.mutateAsync(payload);
    } catch (err) {
      handleInspectionError(err as any);
      return;
    }

    try {
      await saveLabelInfoMutation.mutateAsync({
        ...labelInfo,
        finalBatchId: batch.finalBatchId,
        qcInspectionId: created.inspection?.id,
      });
    } catch {
      // handleLabelInfoError already surfaced the message.
      return;
    }

    pendingInspectionRef.current = null;
    queryClient.invalidateQueries({ queryKey: ['qc-inspections'] });
    queryClient.invalidateQueries({ queryKey: ['qc-retest-limit'] });
    setLabelInfoDialog(false);
    setLabelInfo(null);
    router.push('/qc');
  }, [labelInfo, batch, saveLabelInfoMutation, queryClient, router, handleInspectionError]);

  if (loading && !batch) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-600 mb-4" />
        <p className="text-sm text-gray-500">Loading batch details...</p>
      </div>
    );
  }

  if (!batch) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <p className="text-sm text-gray-500">No batch data available.</p>
        <Button onClick={handleBack} variant="outline">
          Back to QC
        </Button>
      </div>
    );
  }

  const mode: 'inspection' | 'specification' =
    isRetest || batch.draftInspection ? 'inspection' : 'specification';
  const lockSelection = isRetest || Boolean(batch.draftInspection);
  const isSubmitting =
    createInspection.isPending || saveSpecificationMutation.isPending || uploading;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between px-6 py-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            QC Inspection Workspace
          </h1>
          <p className="text-gray-600 mt-1">
            {isRetest
              ? 'Retest Mode'
              : mode === 'specification'
                ? 'Initial Inspection — Define Specification'
                : 'Initial Inspection — Complete Inspection'}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={handleBack}
          className="flex items-center gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to History</span>
        </Button>
      </div>

      <Card className="border border-blue-200 bg-blue-50/40 p-5">
        <div className="flex items-center justify-between pb-3 border-b border-blue-100/60 mb-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-600" />
            <h3 className="font-semibold text-gray-900 text-sm sm:text-base">
              Scanned Batch Details
            </h3>
          </div>
          {isRetest && retestId && (
            <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
              Retest Mode (Inspection #{retestId})
            </span>
          )}
          {!isRetest && mode === 'inspection' && (
            <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
              Specification saved — enter results
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div className="rounded-lg bg-white p-3 border border-blue-100/80 shadow-xs">
            <span className="text-xs font-medium text-gray-500 block">QR ID</span>
            <span className="font-mono font-semibold text-gray-900 mt-0.5 block truncate" title={qrId}>
              {qrId}
            </span>
          </div>
          <div className="rounded-lg bg-white p-3 border border-blue-100/80 shadow-xs">
            <span className="text-xs font-medium text-gray-500 block">Recipe</span>
            <span className="font-semibold text-gray-900 mt-0.5 block truncate" title={`${batch.recipe?.recipeCode || ''} - ${batch.recipe?.name || ''}`}>
              {batch.recipe?.recipeCode || 'N/A'} - {batch.recipe?.name || 'N/A'}
            </span>
          </div>
          <div className="rounded-lg bg-white p-3 border border-blue-100/80 shadow-xs">
            <span className="text-xs font-medium text-gray-500 block">Batch Number</span>
            <span className="font-semibold text-gray-900 mt-0.5 block">
              Batch #{batch.batch?.batchNumber || 'N/A'}
            </span>
          </div>
          <div className="rounded-lg bg-white p-3 border border-blue-100/80 shadow-xs">
            <span className="text-xs font-medium text-gray-500 block">Execution Code</span>
            <span className="font-semibold text-gray-900 mt-0.5 block truncate">
              {batch.batch?.execution?.executionCode || 'N/A'}
            </span>
          </div>
        </div>
      </Card>

      <Card className="border border-gray-200 p-6 bg-white shadow-sm">
        <QcInspectionTable
          ref={qcTableRef}
          specificationParameters={specificationParameters}
          initialParameters={formParameters}
          isRetest={isRetest}
          retestInspectionId={retestId ? Number(retestId) : null}
          isSubmitting={isSubmitting}
          mode={mode}
          lockSelection={lockSelection}
          onSave={mode === 'specification' ? handleSaveSpecification : handleSaveInspection}
          onReset={
            mode === 'specification'
              ? () => {
                  setFormParameters([]);
                }
              : undefined
          }
          showSaveButton={!isRetest}
          inspectedBy={inspectedBy}
          approvedBy={approvedBy}
          onInspectedByChange={setInspectedBy}
          onApprovedByChange={setApprovedBy}
        />

        {/* Retest Audit Details Table - shown only during retest */}
        {isRetest && (
          <div className="mt-4">
            <RetestAuditTable
              isRequired
              previousAudits={batch.previousAudits ?? []}
              onDataChange={handleRetestAuditDataChange}
              onIsCompleteChange={setRetestAuditComplete}
            />

            {/* Retest Inspected by / Approved by (mandatory) */}
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-amber-800">
                    Retest Inspected by <span className="text-red-600">*</span>
                  </Label>
                  <Input
                    type="text"
                    value={inspectedBy}
                    onChange={(e) => setInspectedBy(e.target.value)}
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
                  <Label className="text-xs font-medium text-amber-800">
                    Retest Approved by <span className="text-red-600">*</span>
                  </Label>
                  <Input
                    type="text"
                    value={approvedBy}
                    onChange={(e) => setApprovedBy(e.target.value)}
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
          </div>
        )}

        {isRetest && retestAuditComplete && (
          <div className="flex items-center gap-2 mt-4">
            <Button
              type="button"
              onClick={() => {
                const formData = qcTableRef.current?.getFormData();
                if (formData) {
                  handleSaveInspection(formData.parameters, formData.filesMap);
                }
              }}
              disabled={isSubmitting}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 shadow-sm gap-2"
            >
              {isSubmitting ? (
                <span>Saving retest...</span>
              ) : (
                <>
                  <FileCheck className="h-4 w-4" />
                  <span>Save Retest</span>
                </>
              )}
            </Button>
          </div>
        )}
      </Card>

      <Dialog
        open={labelInfoDialog}
        onOpenChange={(open) => {
          setLabelInfoDialog(open);
          if (!open) {
            // Cancelled: discard the held inspection so nothing is saved.
            pendingInspectionRef.current = null;
            setLabelInfo(null);
            router.push('/qc');
          }
        }}
      >
        <DialogContent className="max-w-lg p-6 bg-white">
          <DialogHeader>
            <DialogTitle>QC Label Information</DialogTitle>
            <DialogDescription>
              Enter label details for printing the QC label.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium text-gray-700">Customer Name *</Label>
                <Input
                  value={labelInfo?.customerName ?? ''}
                  onChange={(e) =>
                    setLabelInfo({ ...labelInfo!, customerName: e.target.value })
                  }
                  placeholder="Enter customer name"
                  className="bg-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-gray-700">Part Name *</Label>
                <Input
                  value={labelInfo?.partName ?? ''}
                  onChange={(e) =>
                    setLabelInfo({ ...labelInfo!, partName: e.target.value })
                  }
                  placeholder="Enter part name"
                  className="bg-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium text-gray-700">Part Number *</Label>
                <Input
                  value={labelInfo?.partNumber ?? ''}
                  onChange={(e) =>
                    setLabelInfo({ ...labelInfo!, partNumber: e.target.value })
                  }
                  placeholder="Enter part number"
                  className="bg-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-gray-700">Expiry Date *</Label>
                <Input
                  type="date"
                  value={labelInfo?.expiryDate ?? ''}
                  onChange={(e) =>
                    setLabelInfo({ ...labelInfo!, expiryDate: e.target.value })
                  }
                  className="bg-white"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-gray-700">Compound Name *</Label>
              <Input
                value={labelInfo?.compoundName ?? ''}
                onChange={(e) =>
                  setLabelInfo({ ...labelInfo!, compoundName: e.target.value })
                }
                placeholder="Enter compound name"
                className="bg-white"
              />
            </div>
            <div className="text-xs text-gray-500 mt-2">
              Batch Number, Mixing Date/Shift, and QC Status are automatically fetched from the database.
            </div>
          </div>

          <DialogFooter>
            <Button
              onClick={() => {
                setLabelInfoDialog(false);
                router.push('/qc');
              }}
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveLabelInfo}
              disabled={saveLabelInfoMutation.isPending || createInspection.isPending}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {saveLabelInfoMutation.isPending || createInspection.isPending ? 'Saving...' : 'Save & Print Label'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}