import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { ReportPayload, ReportTable } from '../export/export.types';

function extractExecutionCode(qrId: string): string {
  if (!qrId) return qrId;

  // BW-QR format: BW-{executionCode}-B{batchNumber}-I{ingredientNumber}
  // e.g. BW-EXE-26334-0001-B02-I01 -> EXE-26334-0001
  const bwMatch = qrId.match(/^BW-(.+)-B\d+-I\d+$/);
  if (bwMatch) {
    return bwMatch[1];
  }

  return qrId;
}

export interface CreateGeneratedReportInput {
  title: string;
  reportType: string;
  generatedBy: string;
  format: string;
  fileName?: string;
  payload: unknown;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateGeneratedReportInput) {
    return this.prisma.generatedReport.create({
      data: {
        title: input.title,
        reportType: input.reportType,
        generatedBy: input.generatedBy,
        format: input.format,
        fileName: input.fileName ?? null,
        status: 'GENERATED',
        payload: input.payload as object,
      },
      select: {
        id: true,
        title: true,
        reportType: true,
        generatedBy: true,
        status: true,
        format: true,
        fileName: true,
        createdAt: true,
      },
    });
  }

  findAll() {
    return this.prisma.generatedReport.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        reportType: true,
        generatedBy: true,
        status: true,
        format: true,
        fileName: true,
        createdAt: true,
      },
    });
  }

  findOne(id: number) {
    return this.prisma.generatedReport.findUnique({ where: { id } });
  }

  async buildQcTraceabilityReport(qrId: string): Promise<ReportPayload> {
    const finalBatch = await this.prisma.finalBatch.findUnique({
      where: { qrId },
      include: {
        recipe: true,
        executionBatch: {
          include: {
            execution: { include: { operator: true } },
            ingredients: { orderBy: { stepSequence: 'asc' } },
            kneaderExecution: true,
            mixingExecution: true,
            masterBatch: true,
          },
        },
        qcInspections: {
          where: { isDraft: false },
          orderBy: [{ attemptNumber: 'desc' }, { testedAt: 'desc' }],
          include: {
            parameters: { include: { batchSpecificationParameter: true } },
            inspectedBy: true,
            retestAudits: true,
            files: true,
          },
        },
        labelInfo: { orderBy: { createdAt: 'desc' } },
        qcReleaseInfo: { orderBy: { createdAt: 'desc' } },
        qcBatchSpecification: { include: { parameters: true } },
      },
    });

    if (!finalBatch) {
      throw new NotFoundException(
        `Final Batch not found for QC Label "${qrId}". Scan a valid FinalBatch QR code (format: FB-{EXECUTION_CODE}-B{batchNum}).`
      );
    }

    const release = finalBatch.qcReleaseInfo[0];
    if (!release) {
      throw new BadRequestException(
        'Batch Disposition is not completed for this QC Label. Complete the Batch Disposition (Release Info) successfully before generating the QC Report.'
      );
    }

    const latestInspection = finalBatch.qcInspections[0];
    const latestResult = latestInspection
      ? latestInspection.overallResult ?? latestInspection.status
      : null;

    const executionBatch = finalBatch.executionBatch;
    const execution = executionBatch?.execution;
    const ingredients = executionBatch?.ingredients ?? [];
    const label = finalBatch.labelInfo[0];

    const materialNames = Array.from(
      new Set(ingredients.map((item) => item.materialName).filter(Boolean))
    );

    const consumedQrs = materialNames.length
      ? await this.prisma.inwardQrCode.findMany({
          where: {
            state: 'CONSUMED',
            inward: { materialName: { in: materialNames } },
          },
          include: { inward: true },
          orderBy: { consumedAt: 'asc' },
        })
      : [];

    const tables: ReportTable[] = [];

    // 1. Batch overview
    tables.push({
      title: '1. Batch Overview',
      columns: [
        { header: 'Field', key: 'field', width: 1.4 },
        { header: 'Value', key: 'value', width: 2.6 },
      ],
      rows: [
        { field: 'QC Label (Final Batch QR)', value: finalBatch.qrId ?? '-' },
        { field: 'Batch Number', value: finalBatch.qrId?.split('-').pop() ?? '-' },
        { field: 'Recipe', value: `${finalBatch.recipe?.recipeCode ?? '-'} - ${finalBatch.recipe?.name ?? '-'}` },
        { field: 'Execution Code', value: execution?.executionCode ?? '-' },
        { field: 'Production Batch No.', value: execution?.productionBatchNumber ?? '-' },
        { field: 'Mode', value: execution?.mode ?? '-' },
        { field: 'Total Batches', value: execution?.totalBatches ?? '-' },
        { field: 'Execution Status', value: execution?.status ?? '-' },
        { field: 'Operator', value: execution?.operatorName ?? execution?.operator?.name ?? '-' },
        { field: 'Execution Created', value: execution?.createdAt ?? '-' },
        { field: 'Execution Batch No.', value: executionBatch?.batchNumber ?? '-' },
        { field: 'Batch Started At', value: executionBatch?.startedAt ?? '-' },
        { field: 'Batch Completed At', value: executionBatch?.completedAt ?? '-' },
        { field: 'Final Batch Created', value: finalBatch.createdAt ?? '-' },
        { field: 'Mixing Completed At', value: finalBatch.mixingCompletedAt ?? '-' },
        { field: 'Shift', value: finalBatch.shift ?? label?.shift ?? '-' },
        { field: 'Expiry Date', value: finalBatch.expiryDate ?? label?.expiryDate ?? '-' },
        { field: 'Final Batch Status', value: finalBatch.status ?? '-' },
        { field: 'QC Overall Result', value: latestResult ?? '-' },
        { field: 'Batch Disposition', value: 'COMPLETED' },
        { field: 'Released By', value: release.releasedBy },
        { field: 'Approved By', value: release.approvedBy },
        { field: 'Supervisor', value: release.supervisorName },
        { field: 'Release Date/Time', value: release.releaseDateTime },
      ],
    });

    // 2. Ingredients & weighing
    tables.push({
      title: '2. Ingredients & Weighing',
      note: `${ingredients.length} ingredient(s) consumed in this QC batch`,
      columns: [
        { header: 'Step', key: 'step', width: 0.7, align: 'center' },
        { header: 'Type', key: 'stepType', width: 0.9 },
        { header: 'Batch Type', key: 'batchType', width: 1 },
        { header: 'Ingredient', key: 'ingredientName', width: 1.6 },
        { header: 'Material', key: 'materialName', width: 1.5 },
        { header: 'Expected', key: 'expected', width: 1, align: 'right' },
        { header: 'Actual', key: 'actual', width: 1, align: 'right' },
        { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
        { header: 'Status', key: 'status', width: 0.9 },
        { header: 'Weighed At', key: 'weighedAt', width: 1.1 },
        { header: 'Completed At', key: 'completedAt', width: 1.1 },
        { header: 'Ingredient QR', key: 'qrId', width: 1.2 },
      ],
      rows: ingredients.map((item) => ({
        step: item.stepSequence,
        stepType: item.stepType,
        batchType: item.batchType,
        ingredientName: item.ingredientName,
        materialName: item.materialName,
        expected: item.actualQuantity !== null && item.actualQuantity !== undefined
          ? item.expectedQuantity
          : item.expectedQuantity,
        actual: item.actualQuantity ?? '-',
        unit: item.unit,
        status: item.status,
        weighedAt: item.weighedAt ?? '-',
        completedAt: item.completedAt ?? '-',
        qrId: item.qrId,
      })),
    });

    // 3. Inward batch traceability (per material, may include multiple batches)
    const inwardRows = consumedQrs.map((qr) => ({
      materialName: qr.inward.materialName,
      inwardBatchNumber: qr.inward.batchNumber ?? '-',
      supplierName: qr.inward.supplierName ?? '-',
      grnNumber: qr.inward.grnNumber ?? '-',
      quantity: qr.inward.quantity,
      unit: qr.inward.unit,
      bagNo: qr.bagNo,
      inwardQrId: qr.qrId,
      mfgDate: qr.inward.mfgDate ?? '-',
      expDate: qr.inward.expDate ?? '-',
      consumedAt: qr.consumedAt ?? '-',
    }));

    tables.push({
      title: '3. Inward Batch Traceability',
      note:
        inwardRows.length > 0
          ? `${inwardRows.length} inward bag/batch record(s) consumed for the materials in this QC batch`
          : 'No consumed inward batch records found for the materials in this batch',
      columns: [
        { header: 'Material', key: 'materialName', width: 1.5 },
        { header: 'Inward Batch', key: 'inwardBatchNumber', width: 1.1 },
        { header: 'Supplier', key: 'supplierName', width: 1.4 },
        { header: 'GRN No.', key: 'grnNumber', width: 1 },
        { header: 'Qty', key: 'quantity', width: 0.8, align: 'right' },
        { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
        { header: 'Bag', key: 'bagNo', width: 0.6, align: 'center' },
        { header: 'Inward QR', key: 'inwardQrId', width: 1.2 },
        { header: 'Mfg Date', key: 'mfgDate', width: 1 },
        { header: 'Exp Date', key: 'expDate', width: 1 },
        { header: 'Consumed At', key: 'consumedAt', width: 1.1 },
      ],
      rows: inwardRows,
    });

    // 4. Process execution (kneader / mixing / master)
    const kneader = executionBatch?.kneaderExecution;
    const mixing = executionBatch?.mixingExecution;
    const master = executionBatch?.masterBatch;
    tables.push({
      title: '4. Process Execution',
      columns: [
        { header: 'Stage', key: 'stage', width: 1.2 },
        { header: 'Field', key: 'field', width: 1.6 },
        { header: 'Value', key: 'value', width: 2.2 },
      ],
      rows: [
        { stage: 'Kneader', field: 'Status', value: kneader?.status ?? '-' },
        { stage: 'Kneader', field: 'Current Batch Type', value: kneader?.currentBatchType ?? '-' },
        { stage: 'Kneader', field: 'Current Step', value: kneader?.currentStepSequence ?? '-' },
        { stage: 'Kneader', field: 'Recipe Written', value: kneader ? (kneader.recipeWritten ? 'Yes' : 'No') : '-' },
        { stage: 'Mixing', field: 'Status', value: mixing?.status ?? '-' },
        { stage: 'Mixing', field: 'Current Batch Type', value: mixing?.currentBatchType ?? '-' },
        { stage: 'Mixing', field: 'Current Stage', value: mixing?.currentStageSequence ?? '-' },
        { stage: 'Mixing', field: 'Started At', value: mixing?.startedAt ?? '-' },
        { stage: 'Mixing', field: 'Completed At', value: mixing?.completedAt ?? '-' },
        { stage: 'Master Batch', field: 'QR', value: master?.qrId ?? '-' },
        { stage: 'Master Batch', field: 'Status', value: master?.status ?? '-' },
        { stage: 'Master Batch', field: 'Created At', value: master?.createdAt ?? '-' },
        { stage: 'Master Batch', field: 'Consumed At', value: master?.consumedAt ?? '-' },
      ],
    });

    // 5. QC inspections
    tables.push({
      title: '5. QC Inspections',
      note: `${finalBatch.qcInspections.length} completed inspection attempt(s)`,
      columns: [
        { header: 'Attempt', key: 'attempt', width: 0.7, align: 'center' },
        { header: 'Tested At', key: 'testedAt', width: 1.2 },
        { header: 'Status', key: 'status', width: 0.9 },
        { header: 'Overall', key: 'overall', width: 0.9 },
        { header: 'Inspected By', key: 'inspectedBy', width: 1.3 },
        { header: 'Approved By', key: 'approvedBy', width: 1.3 },
        { header: 'Remarks', key: 'remarks', width: 1.8 },
      ],
      rows: finalBatch.qcInspections.map((inspection) => ({
        attempt: inspection.attemptNumber,
        testedAt: inspection.testedAt,
        status: inspection.status,
        overall: inspection.overallResult ?? '-',
        inspectedBy: inspection.inspectedByName ?? inspection.inspectedBy?.name ?? '-',
        approvedBy: inspection.approvedByName ?? '-',
        remarks: inspection.remarks ?? '-',
      })),
    });

    // 6. QC parameter results (per inspection)
    const parameterRows = finalBatch.qcInspections
      .slice()
      .sort((a, b) => a.attemptNumber - b.attemptNumber)
      .flatMap((inspection) =>
        inspection.parameters.map((parameter) => {
          const target =
            parameter.targetValue ??
            parameter.batchSpecificationParameter?.targetValue ??
            null;
          const actual = parameter.actualValue ?? null;
          const result = parameter.result ?? '-';
          const tolerance =
            parameter.batchSpecificationParameter?.tolerance;
          const hasData =
            target !== null ||
            actual !== null ||
            result !== '-' ||
            tolerance !== null &&
            tolerance !== undefined ||
            (parameter.observations &&
              parameter.observations.trim() !== '');
          return {
            attempt: inspection.attemptNumber,
            parameter:
              parameter.batchSpecificationParameter?.name ||
              parameter.specificationText ||
              '-',
            unit:
              parameter.unit ??
              parameter.batchSpecificationParameter?.unit ??
              '-',
            target: target !== null ? Number(target).toFixed(2) : '-',
            tolerance:
              tolerance !== null && tolerance !== undefined
                ? Number(tolerance).toFixed(2)
                : '-',
            actual: actual ? String(actual) : '-',
            result,
            observations: parameter.observations ?? '-',
            _hasData: hasData,
          };
        })
      )
      .filter((row) => row._hasData)
      .map(({ _hasData, ...row })=> row);
    tables.push({
      title: '6. QC Parameter Results',
      note: `${finalBatch.qcInspections.length} completed inspection attempt(s)`,
      columns: [
        { header: 'Attempt', key: 'attempt', width: 0.7, align: 'center' },
        { header: 'Parameter', key: 'parameter', width: 1.6 },
        { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
        { header: 'Target', key: 'target', width: 0.9, align: 'right' },
        { header: 'Tolerance', key: 'tolerance', width: 0.9, align: 'right' },
        { header: 'Actual', key: 'actual', width: 0.9, align: 'right' },
        { header: 'Result', key: 'result', width: 0.8 },
        { header: 'Observations', key: 'observations', width: 1.8 },
      ],
      rows: parameterRows,
    });

    // 7. Retest audits
    const retestRows = finalBatch.qcInspections.flatMap((inspection) =>
      inspection.retestAudits.map((audit) => ({
        attempt: inspection.attemptNumber,
        dateTime: audit.dateTime,
        stage: audit.stage,
        deviation: audit.deviation,
        reason: audit.reason,
        actionTaken: audit.actionTaken,
        approvedBy: audit.approvedBy,
      }))
    );
    if (retestRows.length > 0) {
      tables.push({
        title: '7. Retest Audits',
        columns: [
          { header: 'Attempt', key: 'attempt', width: 0.7, align: 'center' },
          { header: 'Date/Time', key: 'dateTime', width: 1.2 },
          { header: 'Stage', key: 'stage', width: 1 },
          { header: 'Deviation', key: 'deviation', width: 1.4 },
          { header: 'Reason', key: 'reason', width: 1.6 },
          { header: 'Action Taken', key: 'actionTaken', width: 1.6 },
          { header: 'Approved By', key: 'approvedBy', width: 1.2 },
        ],
        rows: retestRows,
      });
    }

    // 8. Label info
    if (label) {
      tables.push({
        title: '8. QC Label Information',
        columns: [
          { header: 'Field', key: 'field', width: 1.4 },
          { header: 'Value', key: 'value', width: 2.6 },
        ],
        rows: [
          { field: 'Customer Name', value: label.customerName },
          { field: 'Part Name', value: label.partName },
          { field: 'Part Number', value: label.partNumber },
          { field: 'Compound Name', value: label.compoundName },
          { field: 'Batch Number', value: label.batchNumber },
          { field: 'Mixing Date', value: label.mixingDate ?? '-' },
          { field: 'Shift', value: label.shift ?? '-' },
          { field: 'Expiry Date', value: label.expiryDate },
          { field: 'QC Status', value: label.qcStatus },
        ],
      });
    }

    // 9. Batch disposition / release
    tables.push({
      title: '9. Batch Disposition (Release)',
      columns: [
        { header: 'Field', key: 'field', width: 1.4 },
        { header: 'Value', key: 'value', width: 2.6 },
      ],
      rows: [
        { field: 'Disposition Status', value: 'COMPLETED' },
        { field: 'Released By', value: release.releasedBy },
        { field: 'Approved By', value: release.approvedBy },
        { field: 'Supervisor Name', value: release.supervisorName },
        { field: 'Release Date/Time', value: release.releaseDateTime },
      ],
    });

    return {
      title: 'QC Batch Traceability Report',
      subtitle: `End-to-end traceability from inward to batch disposition - ${finalBatch.qrId ?? qrId}`,
      fileName: `qc-traceability-${(finalBatch.qrId ?? qrId).replace(/[^a-zA-Z0-9]+/g, '-')}`,
      filters: [
        `QC Label: ${qrId}`,
        `Batch Number: ${finalBatch.qrId?.split('-').pop() ?? '-'}`,
        `Disposition: COMPLETED`,
      ],
      kpis: [
        { label: 'QC Overall Result', value: latestResult ?? '-' },
        { label: 'Ingredients Used', value: ingredients.length },
        { label: 'Inward Batches', value: new Set(inwardRows.map((r) => r.inwardBatchNumber)).size },
        { label: 'QC Attempts', value: finalBatch.qcInspections.length },
      ],
      tables,
    };
  }

  async getCompletedExecutions() {
    const executions = await this.prisma.execution.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { createdAt: 'desc' },
      select: {
        executionCode: true,
        recipeCode: true,
        recipeName: true,
        totalBatches: true,
        status: true,
        mode: true,
        operatorName: true,
        createdAt: true,
        batches: {
          orderBy: { batchNumber: 'asc' },
          select: { batchNumber: true, status: true },
        },
      },
    });

    return executions.map((e) => ({
      executionCode: e.executionCode,
      recipeCode: e.recipeCode,
      recipeName: e.recipeName,
      totalBatches: e.totalBatches,
      status: e.status,
      mode: e.mode,
      operatorName: e.operatorName,
      createdAt: e.createdAt,
      batchCount: e.batches.length,
    }));
  }

  async getExecutionBatches(executionCode: string) {
    const code = extractExecutionCode(executionCode);
    const execution = await this.prisma.execution.findUnique({
      where: { executionCode: code },
      select: {
        executionCode: true,
        recipeCode: true,
        recipeName: true,
        totalBatches: true,
        status: true,
        mode: true,
        operatorName: true,
        batches: {
          orderBy: { batchNumber: 'asc' },
          select: {
            batchNumber: true,
            status: true,
            startedAt: true,
            completedAt: true,
          },
        },
      },
    });

    if (!execution) {
      throw new NotFoundException(
        `Execution not found for label "${executionCode}".`
      );
    }

    if (execution.status !== 'COMPLETED') {
      throw new BadRequestException(
        `Execution "${executionCode}" is not completed (status: ${execution.status}). Only completed executions can be reported.`
      );
    }

    return {
      executionCode: execution.executionCode,
      recipeCode: execution.recipeCode,
      recipeName: execution.recipeName,
      totalBatches: execution.totalBatches,
      status: execution.status,
      mode: execution.mode,
      operatorName: execution.operatorName,
      batches: execution.batches.map((b) => ({
        batchNumber: b.batchNumber,
        status: b.status,
        startedAt: b.startedAt,
        completedAt: b.completedAt,
      })),
    };
  }

  async buildExecutionTraceabilityReport(
    executionCode: string,
    scope: 'all' | 'batch',
    batchNumber?: number
  ): Promise<ReportPayload> {
    const code = extractExecutionCode(executionCode);
    const execution = await this.prisma.execution.findUnique({
      where: { executionCode: code },
      include: {
        recipe: true,
        operator: true,
        batches: {
          orderBy: { batchNumber: 'asc' },
          include: {
            ingredients: { orderBy: { stepSequence: 'asc' } },
            kneaderExecution: true,
            masterBatch: true,
            mixingExecution: true,
            finalBatch: {
              include: {
                qcInspections: {
                  where: { isDraft: false },
                  orderBy: [{ attemptNumber: 'desc' }, { testedAt: 'desc' }],
                  include: {
                    parameters: {
                      include: { batchSpecificationParameter: true },
                    },
                  },
                },
                qcReleaseInfo: true,
              },
            },
          },
        },
      },
    });

    if (!execution) {
      throw new NotFoundException(
        `Execution not found for label "${executionCode}".`
      );
    }

    if (execution.status !== 'COMPLETED') {
      throw new BadRequestException(
        `Execution "${executionCode}" is not completed (status: ${execution.status}). Only completed executions can be exported.`
      );
    }

    let batches = execution.batches;
    if (scope === 'batch' && batchNumber !== undefined) {
      batches = batches.filter((b) => b.batchNumber === batchNumber);
      if (batches.length === 0) {
        throw new NotFoundException(
          `Batch ${batchNumber} not found in execution "${executionCode}".`
        );
      }
    }

    const tables: ReportTable[] = [];

    // 1. Execution Overview
    tables.push({
      title: '1. Execution Overview',
      columns: [
        { header: 'Field', key: 'field', width: 1.4 },
        { header: 'Value', key: 'value', width: 2.6 },
      ],
      rows: [
        {
          field: 'Execution Label',
          value: execution.executionCode ?? '-',
        },
        {
          field: 'Recipe',
          value: `${execution.recipe?.recipeCode ?? '-'} - ${execution.recipe?.name ?? '-'}`,
        },
        { field: 'Mode', value: execution.mode ?? '-' },
        { field: 'Total Batches', value: String(execution.totalBatches ?? '-') },
        { field: 'Status', value: execution.status ?? '-' },
        {
          field: 'Operator',
          value:
            execution.operatorName ??
            execution.operator?.name ??
            execution.operator?.username ??
            '-',
        },
        {
          field: 'Production Batch No.',
          value: execution.productionBatchNumber ?? '-',
        },
        { field: 'Created At', value: execution.createdAt ?? '-' },
        {
          field: 'Scope',
          value:
            scope === 'batch' ? `Batch ${batchNumber}` : 'All Batches',
        },
      ],
    });

    // 2. Batches Summary
    tables.push({
      title: '2. Batches Summary',
      note: `${batches.length} batch(es)${
        scope === 'batch' ? ' (selected)' : ''
      }`,
      columns: [
        { header: 'Batch No.', key: 'batchNumber', width: 0.8, align: 'center' },
        { header: 'Status', key: 'status', width: 1 },
        { header: 'Kneader', key: 'kneaderStatus', width: 0.9 },
        { header: 'Mixing', key: 'mixingStatus', width: 0.8 },
        { header: 'Started At', key: 'startedAt', width: 1.1 },
        { header: 'Completed At', key: 'completedAt', width: 1.1 },
      ],
      rows: batches.map((b) => ({
        batchNumber: b.batchNumber,
        status: b.status,
        kneaderStatus: b.kneaderExecution?.status ?? '-',
        mixingStatus: b.mixingExecution?.status ?? '-',
        startedAt: b.startedAt ?? '-',
        completedAt: b.completedAt ?? '-',
      })),
    });

    // Per-batch details
    for (const batch of batches) {
      // Ingredients & Weighing
      const ingredientRows = batch.ingredients.map((item) => ({
        step: item.stepSequence,
        type: item.stepType,
        batchType: item.batchType,
        ingredient: item.ingredientName,
        material: item.materialName,
        expected: item.expectedQuantity ?? '-',
        actual: item.actualQuantity ?? '-',
        tolerance: item.tolerance ?? '-',
        unit: item.unit,
        status: item.status,
        weighedAt: item.weighedAt ?? '-',
        completedAt: item.completedAt ?? '-',
      }));

      tables.push({
        title: `3. Batch ${batch.batchNumber} - Ingredients & Weighing`,
        columns: [
          { header: 'Step', key: 'step', width: 0.6, align: 'center' },
          { header: 'Type', key: 'type', width: 0.8 },
          { header: 'Batch Type', key: 'batchType', width: 0.9 },
          { header: 'Ingredient', key: 'ingredient', width: 1.4 },
          { header: 'Material', key: 'material', width: 1.3 },
          { header: 'Expected', key: 'expected', width: 0.9, align: 'right' },
          { header: 'Actual', key: 'actual', width: 0.8, align: 'right' },
          { header: 'Tolerance', key: 'tolerance', width: 0.9, align: 'right' },
          { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
          { header: 'Status', key: 'status', width: 0.8 },
          { header: 'Weighed At', key: 'weighedAt', width: 1 },
          { header: 'Completed At', key: 'completedAt', width: 1 },
        ],
        rows: ingredientRows,
      });

      // Process Execution
      const kneader = batch.kneaderExecution;
      const mixing = batch.mixingExecution;
      const master = batch.masterBatch;
      const final = batch.finalBatch;

      const processRows = [];
      if (kneader) {
        processRows.push(
          { stage: 'Kneader', field: 'Status', value: kneader.status ?? '-' },
          {
            stage: 'Kneader',
            field: 'Batch Type',
            value: kneader.currentBatchType ?? '-',
          },
          {
            stage: 'Kneader',
            field: 'Current Step',
            value: kneader.currentStepSequence ?? '-',
          },
          {
            stage: 'Kneader',
            field: 'Recipe Written',
            value: kneader.recipeWritten ? 'Yes' : 'No',
          }
        );
      }
      if (mixing) {
        processRows.push(
          { stage: 'Mixing', field: 'Status', value: mixing.status ?? '-' },
          {
            stage: 'Mixing',
            field: 'Batch Type',
            value: mixing.currentBatchType ?? '-',
          },
          {
            stage: 'Mixing',
            field: 'Current Stage',
            value: mixing.currentStageSequence ?? '-',
          },
          { stage: 'Mixing', field: 'Started At', value: mixing.startedAt ?? '-' },
          {
            stage: 'Mixing',
            field: 'Completed At',
            value: mixing.completedAt ?? '-',
          }
        );
      }
      if (master) {
        processRows.push(
          { stage: 'Master Batch', field: 'QR', value: master.qrId ?? '-' },
          { stage: 'Master Batch', field: 'Status', value: master.status ?? '-' },
          {
            stage: 'Master Batch',
            field: 'Created At',
            value: master.createdAt ?? '-',
          },
          {
            stage: 'Master Batch',
            field: 'Consumed At',
            value: master.consumedAt ?? '-',
          }
        );
      }
      if (final) {
        processRows.push(
          { stage: 'Final Batch', field: 'QR', value: final.qrId ?? '-' },
          { stage: 'Final Batch', field: 'Status', value: final.status ?? '-' },
          {
            stage: 'Final Batch',
            field: 'Mixing Completed',
            value: final.mixingCompletedAt ?? '-',
          },
          { stage: 'Final Batch', field: 'Expiry Date', value: final.expiryDate ?? '-' }
        );
      }

      tables.push({
        title: `4. Batch ${batch.batchNumber} - Process Execution`,
        columns: [
          { header: 'Stage', key: 'stage', width: 1.1 },
          { header: 'Field', key: 'field', width: 1.4 },
          { header: 'Value', key: 'value', width: 2.5 },
        ],
        rows: processRows,
      });

      // QC Inspection (only if finalBatch exists)
      if (final) {
        const inspections = final.qcInspections ?? [];
        const latest = inspections[0];
        const latestResult = latest
          ? latest.overallResult ?? latest.status ?? '-'
          : '-';
        const release = final.qcReleaseInfo?.[0];

        tables.push({
          title: `5. Batch ${batch.batchNumber} - QC Inspection`,
          columns: [
            { header: 'Field', key: 'field', width: 1.4 },
            { header: 'Value', key: 'value', width: 2.6 },
          ],
          rows: [
            { field: 'QC Attempts', value: String(inspections.length) },
            {
              field: 'Latest Overall Result',
              value: latestResult,
            },
            {
              field: 'Batch Disposition',
              value: release ? 'COMPLETED' : 'PENDING',
            },
            ...(release
              ? [
                  {
                    field: 'Released By',
                    value: release.releasedBy,
                  },
                  {
                    field: 'Approved By',
                    value: release.approvedBy,
                  },
                  {
                    field: 'Supervisor',
                    value: release.supervisorName,
                  },
                  {
                    field: 'Release Date/Time',
                    value: release.releaseDateTime,
                  },
                ]
              : []),
          ],
        });

        // QC Parameter Results per attempt
        const paramRows = inspections
          .slice()
          .sort((a, b) => a.attemptNumber - b.attemptNumber)
          .flatMap((inspection) =>
            inspection.parameters.map((parameter) => {
              const target =
                parameter.targetValue ??
                parameter.batchSpecificationParameter?.targetValue ??
                null;
              const actual = parameter.actualValue ?? null;
              const tolerance =
                parameter.batchSpecificationParameter?.tolerance;
              const result = parameter.result ?? '-';
              const hasData =
                target !== null ||
                actual !== null ||
                result !== '-' ||
                (tolerance !== null && tolerance !== undefined) ||
                (parameter.observations &&
                  parameter.observations.trim() !== '');
              return {
                attempt: inspection.attemptNumber,
                parameter:
                  parameter.batchSpecificationParameter?.name ||
                  parameter.specificationText ||
                  '-',
                unit:
                  parameter.unit ??
                  parameter.batchSpecificationParameter?.unit ??
                  '-',
                target:
                  target !== null ? Number(target).toFixed(2) : '-',
                tolerance:
                  tolerance !== null && tolerance !== undefined
                    ? Number(tolerance).toFixed(2)
                    : '-',
                actual: actual ? String(actual) : '-',
                result,
                observations: parameter.observations ?? '-',
                _hasData: hasData,
              };
            })
          )
          .filter((row) => row._hasData)
          .map(({ _hasData, ...row }) => row);

        if (paramRows.length > 0) {
          tables.push({
            title: `6. Batch ${batch.batchNumber} - QC Parameter Results`,
            columns: [
              { header: 'Attempt', key: 'attempt', width: 0.7, align: 'center' },
              { header: 'Parameter', key: 'parameter', width: 1.5 },
              { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
              { header: 'Target', key: 'target', width: 0.9, align: 'right' },
              { header: 'Tolerance', key: 'tolerance', width: 0.9, align: 'right' },
              { header: 'Actual', key: 'actual', width: 0.9, align: 'right' },
              { header: 'Result', key: 'result', width: 0.8 },
              { header: 'Observations', key: 'observations', width: 1.8 },
            ],
            rows: paramRows,
          });
        }
      }
    }

    return {
      title: 'Execution Traceability Report',
      subtitle: `End-to-end execution report - ${execution.executionCode ?? executionCode}`,
      fileName: `execution-traceability-${(
        execution.executionCode ?? executionCode
      ).replace(/[^a-zA-Z0-9]+/g, '-')}`,
      filters: [
        `Execution: ${execution.executionCode ?? executionCode}`,
        `Scope: ${scope === 'batch' ? `Batch ${batchNumber}` : 'All Batches'}`,
        `Execution Status: ${execution.status}`,
      ],
      kpis: [
        { label: 'Execution Code', value: execution.executionCode ?? '-' },
        { label: 'Total Batches', value: String(execution.totalBatches ?? '-') },
        { label: 'Batches in Report', value: batches.length },
        { label: 'Status', value: execution.status ?? '-' },
      ],
      tables,
    };
  }
}