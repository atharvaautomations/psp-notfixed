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

type BatchIngredientLike = {
  batchType: string;
  expectedQuantity: number;
  actualQuantity: number | null;
  unit: string;
  baseExpectedQuantity?: number | null;
  baseActualQuantity?: number | null;
  baseUnit?: string | null;
  timerSeconds?: number | null;
  stepSequence?: number | null;
  materialName: string;
  ingredientName: string;
};

export interface BatchReportParameterInput {
  /** Which parameter table the row belongs to. */
  table?: 'MASTER' | 'FINAL' | string | null;
  parameter?: string | null;
  setValue?: string | null;
  actualValue?: string | null;
  status?: string | null;
}

const toNumber = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

const formatDateOnly = (value: unknown): string => {
  if (!value) return '-';
  const date = new Date(value as string);
  return isNaN(date.getTime()) ? '-' : date.toISOString().slice(0, 10);
};

/**
 * The weighing terminal stores some actual quantities in grams while the
 * ingredient unit is KG. Normalise those values before they are reported.
 */
const normaliseQuantity = (
  quantity: unknown,
  unit: string | null | undefined,
  expected: unknown
): number => {
  const qty = toNumber(quantity);
  const expectedQty = toNumber(expected);
  if (
    unit &&
    String(unit).toUpperCase() === 'KG' &&
    expectedQty > 0 &&
    qty >= expectedQty * 100
  ) {
    return round3(qty / 1000);
  }
  return round3(qty);
};

/**
 * The weighing terminal can store an actual quantity in grams while the
 * ingredient is defined in KG. The base* columns keep the value in the
 * ingredient's own unit, so they are authoritative; the legacy fields are only
 * a fallback for rows written before those columns existed.
 */
const resolveIngredientQuantity = (ingredient: BatchIngredientLike) => {
  const hasBase =
    ingredient.baseExpectedQuantity !== null &&
    ingredient.baseExpectedQuantity !== undefined;

  if (hasBase) {
    const actualBase = ingredient.baseActualQuantity;
    return {
      expected: round3(toNumber(ingredient.baseExpectedQuantity)),
      actual:
        actualBase === null || actualBase === undefined
          ? null
          : round3(toNumber(actualBase)),
      unit: ingredient.baseUnit ?? ingredient.unit,
    };
  }

  return {
    expected: round3(toNumber(ingredient.expectedQuantity)),
    actual:
      ingredient.actualQuantity === null || ingredient.actualQuantity === undefined
        ? null
        : normaliseQuantity(
            ingredient.actualQuantity,
            ingredient.unit,
            ingredient.expectedQuantity
          ),
    unit: ingredient.unit,
  };
};

const sumBatchWeight = (ingredients: BatchIngredientLike[], batchType: string) => {
  const rows = ingredients.filter((row) => row.batchType === batchType);
  if (rows.length === 0) {
    return { weight: null as number | null, unit: 'KG' };
  }

  let total = 0;
  let unit = 'KG';
  for (const row of rows) {
    const quantity = resolveIngredientQuantity(row);
    total += quantity.actual ?? quantity.expected;
    if (quantity.unit) unit = quantity.unit;
  }

  return { weight: round3(total), unit };
};

const sumMixingSeconds = (ingredients: BatchIngredientLike[], batchType: string) => {
  const steps = new Set<number>();
  let total = 0;

  for (const row of ingredients) {
    if (row.batchType !== batchType) continue;
    const step = row.stepSequence ?? 0;
    if (steps.has(step)) continue;
    steps.add(step);
    total += toNumber(row.timerSeconds);
  }

  return steps.size === 0 ? null : total;
};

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

  findOneFull(id: number) {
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
        expected: resolveIngredientQuantity(
          item as unknown as BatchIngredientLike
        ).expected,
        actual:
          resolveIngredientQuantity(item as unknown as BatchIngredientLike)
            .actual ?? '-',
        unit: resolveIngredientQuantity(item as unknown as BatchIngredientLike)
          .unit,
        status: item.status,
        weighedAt: item.weighedAt ?? '-',
        completedAt: item.completedAt ?? '-',
        qrId: item.qrId,
      })),
    });

    // 3. Inward batch traceability (per material, may include multiple batches)
    // Inward stock is tracked per lot and nothing links an execution ingredient
    // to a specific inward bag, so the quantity required for each material of
    // this batch is allocated over the inward lots of that material (earliest
    // expiry first) - the same FIFO resolution Process Tracking uses.
    const requiredByMaterial = new Map<string, number>();
    for (const ingredient of ingredients) {
      if (!ingredient.materialName) continue;
      const quantity = resolveIngredientQuantity(
        ingredient as unknown as BatchIngredientLike
      );
      const required = quantity.actual ?? quantity.expected;
      if (required <= 0) continue;
      requiredByMaterial.set(
        ingredient.materialName,
        round3((requiredByMaterial.get(ingredient.materialName) ?? 0) + required)
      );
    }

    const inwardLots = requiredByMaterial.size
      ? await this.prisma.inwardEntry.findMany({
          where: { materialName: { in: [...requiredByMaterial.keys()] } },
          orderBy: [{ expDate: 'asc' }, { createdAt: 'asc' }],
          include: { qrCodes: { orderBy: { bagNo: 'asc' } } },
        })
      : [];

    const inwardRows = [...requiredByMaterial.entries()].flatMap(
      ([materialName, required]) => {
        const rows: Array<Record<string, string | number | Date>> = [];
        let remaining = required;

        for (const lot of inwardLots) {
          if (remaining <= 0) break;
          if (lot.materialName !== materialName) continue;

          const lotQuantity = toNumber(lot.quantity);
          if (lotQuantity <= 0) continue;

          const allocated = Math.min(lotQuantity, remaining);
          remaining = round3(remaining - allocated);

          const bagWeight = toNumber(lot.bagWeight);
          // Draw the bags in order until the allocated quantity is covered.
          const bagsNeeded = lot.qrCodes.length
            ? Math.min(
                lot.qrCodes.length,
                Math.max(1, Math.ceil(allocated / (bagWeight || allocated)))
              )
            : 0;
          const bags = lot.qrCodes.slice(0, bagsNeeded);

          const baseRow = {
            materialName: lot.materialName,
            inwardBatchNumber: lot.batchNumber ?? '-',
            supplierName: lot.supplierName ?? '-',
            grnNumber: lot.grnNumber ?? `Inward #${lot.id}`,
            unit: lot.unit,
            mfgDate: formatDateOnly(lot.mfgDate),
            expDate: formatDateOnly(lot.expDate),
          };

          if (bags.length === 0) {
            rows.push({
              ...baseRow,
              quantity: round3(allocated),
              bagNo: '-',
              inwardQrId: '-',
              consumedAt: '-',
            });
            continue;
          }

          let lotRemaining = allocated;
          for (const bag of bags) {
            const quantity = round3(
              Math.min(bagWeight > 0 ? bagWeight : allocated, lotRemaining)
            );
            lotRemaining = round3(lotRemaining - quantity);

            rows.push({
              ...baseRow,
              quantity,
              bagNo: bag.bagNo,
              inwardQrId: bag.qrId,
              consumedAt: bag.consumedAt ?? bag.scannedAtProduction ?? '-',
            });
          }
        }

        return rows;
      }
    );

    tables.push({
      title: '3. Inward Batch Traceability',
      note:
        inwardRows.length > 0
          ? `${inwardRows.length} inward lot record(s) traced for the materials in this QC batch`
          : 'No inward batch records found for the materials in this batch',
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
            masterBatch: { select: { id: true } },
            finalBatch: { select: { id: true } },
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
        hasMasterBatch: Boolean(b.masterBatch),
        hasFinalBatch: Boolean(b.finalBatch),
      })),
    };
  }

  /**
   * Values needed to prefill the Batch Report parameter tables for a single
   * batch of a completed execution.
   */
  async getBatchReportDetails(executionCode: string, batchNumber: number) {
    const code = extractExecutionCode(executionCode);
    const execution = await this.prisma.execution.findUnique({
      where: { executionCode: code },
      select: {
        executionCode: true,
        status: true,
        batches: {
          where: { batchNumber },
          select: {
            batchNumber: true,
            status: true,
            masterBatch: { select: { qrId: true, status: true } },
            finalBatch: { select: { qrId: true, status: true } },
            ingredients: {
              orderBy: { stepSequence: 'asc' },
              select: {
                batchType: true,
                expectedQuantity: true,
                actualQuantity: true,
                unit: true,
                baseExpectedQuantity: true,
                baseActualQuantity: true,
                baseUnit: true,
                timerSeconds: true,
                stepSequence: true,
                materialName: true,
                ingredientName: true,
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
        `Execution "${executionCode}" is not completed (status: ${execution.status}). Only completed executions can be reported.`
      );
    }

    const batch = execution.batches[0];
    if (!batch) {
      throw new NotFoundException(
        `Batch ${batchNumber} not found in execution "${executionCode}".`
      );
    }

    const ingredients = batch.ingredients as BatchIngredientLike[];
    const hasMasterBatch = Boolean(batch.masterBatch);
    const hasFinalBatch = Boolean(batch.finalBatch);

    const masterWeight = sumBatchWeight(ingredients, 'MASTER_BATCH');
    const finalWeight = sumBatchWeight(ingredients, 'FINAL_BATCH');

    return {
      executionCode: execution.executionCode,
      batchNumber: batch.batchNumber,
      status: batch.status,
      hasMasterBatch,
      hasFinalBatch,
      masterBatch: hasMasterBatch
        ? {
            qrId: batch.masterBatch?.qrId ?? null,
            batchWeight: masterWeight.weight,
            unit: masterWeight.unit,
            mixingTimeSeconds: sumMixingSeconds(ingredients, 'MASTER_BATCH'),
          }
        : null,
      finalBatch: hasFinalBatch
        ? {
            finalBatchNo: batch.finalBatch?.qrId ?? null,
            batchWeight: finalWeight.weight,
            unit: finalWeight.unit,
            mixingTimeSeconds: sumMixingSeconds(ingredients, 'FINAL_BATCH'),
          }
        : null,
    };
  }

  /**
   * Inward GR numbers behind each ingredient of the given batches, resolved the
   * same way as the process-tracking ingredient popup: FIFO (earliest expiry
   * first) allocation of the ingredient quantity over the inward lots of the
   * same material. The database does not link an execution ingredient to a GRN
   * directly, which is why one ingredient can map to several GR numbers.
   */
  private async buildIngredientGrnRows(
    batches: Array<{ batchNumber: number; ingredients: BatchIngredientLike[] }>
  ) {
    const materials = new Set<string>();
    for (const batch of batches) {
      for (const ingredient of batch.ingredients) {
        if (ingredient.materialName) materials.add(ingredient.materialName);
      }
    }

    if (materials.size === 0) return [];

    const lots = await this.prisma.inwardEntry.findMany({
      where: { materialName: { in: [...materials] } },
      orderBy: [{ expDate: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        materialName: true,
        supplierName: true,
        batchNumber: true,
        grnNumber: true,
        grnDate: true,
        mfgDate: true,
        expDate: true,
        quantity: true,
        unit: true,
      },
    });

    const rows: Array<{
      batchNumber: number;
      step: number | string;
      ingredient: string;
      material: string;
      grnNumber: string;
      grnDate: string;
      inwardBatch: string;
      supplier: string;
      mfgDate: string;
      expDate: string;
      quantity: number;
      unit: string;
    }> = [];

    for (const batch of batches) {
      for (const ingredient of batch.ingredients) {
        if (!ingredient.materialName) continue;

        const ingredientQuantity = resolveIngredientQuantity(ingredient);
        let remaining =
          ingredientQuantity.actual ?? ingredientQuantity.expected;
        if (remaining <= 0) continue;

        const materialLots = lots.filter(
          (lot) => lot.materialName === ingredient.materialName
        );

        for (const lot of materialLots) {
          if (remaining <= 0) break;
          const lotQuantity = toNumber(lot.quantity);
          if (lotQuantity <= 0) continue;
          const allocated = Math.min(lotQuantity, remaining);
          remaining = round3(remaining - allocated);

          rows.push({
            batchNumber: batch.batchNumber,
            step: ingredient.stepSequence ?? '-',
            ingredient: ingredient.ingredientName,
            material: ingredient.materialName,
            grnNumber: lot.grnNumber ?? `Inward #${lot.id}`,
            grnDate: formatDateOnly(lot.grnDate),
            inwardBatch: lot.batchNumber ?? '-',
            supplier: lot.supplierName ?? '-',
            mfgDate: formatDateOnly(lot.mfgDate),
            expDate: formatDateOnly(lot.expDate),
            quantity: round3(allocated),
            unit: lot.unit ?? ingredient.unit,
          });
        }

        if (remaining > 0) {
          rows.push({
            batchNumber: batch.batchNumber,
            step: ingredient.stepSequence ?? '-',
            ingredient: ingredient.ingredientName,
            material: ingredient.materialName,
            grnNumber: 'Unmatched',
            grnDate: '-',
            inwardBatch: '-',
            supplier: '-',
            mfgDate: '-',
            expDate: '-',
            quantity: round3(remaining),
            unit: ingredient.unit,
          });
        }
      }
    }

    return rows;
  }

  async buildExecutionTraceabilityReport(
    executionCode: string,
    scope: 'all' | 'batch',
    batchNumber?: number,
    batchParameters?: BatchReportParameterInput[]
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

    // Inward GR numbers per ingredient, same FIFO split as the process-tracking
    // ingredient popup. Used by the ingredients table and its GR detail table.
    const ingredientGrnRows = await this.buildIngredientGrnRows(
      batches.map((batch) => ({
        batchNumber: batch.batchNumber,
        ingredients: batch.ingredients as unknown as BatchIngredientLike[],
      }))
    );

    const grnNumbersByIngredient = new Map<string, string[]>();
    for (const row of ingredientGrnRows) {
      const key = `${row.batchNumber}|${row.step}|${row.ingredient}`;
      const list = grnNumbersByIngredient.get(key) ?? [];
      if (!list.includes(row.grnNumber)) list.push(row.grnNumber);
      grnNumbersByIngredient.set(key, list);
    }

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

    // Master/Final batch parameters captured on the Generate Report form. They
    // describe the batch itself, so they are printed right after that batch's
    // process execution and before its QC inspection.
    const parameterRows = (batchParameters ?? []).filter(
      (row) =>
        row &&
        typeof row.parameter === 'string' &&
        row.parameter.trim() !== ''
    );

    const pushParameterTable = (
      batchNumberValue: number,
      table: 'MASTER' | 'FINAL',
      label: string
    ) => {
      const rows = parameterRows
        .filter((row) => String(row.table ?? '').toUpperCase() === table)
        .map((row) => ({
          parameter: (row.parameter ?? '').trim(),
          setValue: row.setValue && row.setValue.trim() ? row.setValue : '-',
          actualValue:
            row.actualValue && row.actualValue.trim() ? row.actualValue : '-',
          status:
            row.status && row.status.trim() ? row.status.toUpperCase() : '-',
        }));

      if (rows.length === 0) return;

      tables.push({
        title: `${tables.length + 1}. Batch ${batchNumberValue} - ${label}`,
        columns: [
          { header: 'Parameter', key: 'parameter', width: 1.6 },
          { header: 'Set Value', key: 'setValue', width: 1.2 },
          { header: 'Actual Value', key: 'actualValue', width: 1.2 },
          { header: 'Status', key: 'status', width: 0.8 },
        ],
        rows,
      });
    };

    // Per-batch details
    for (const batch of batches) {
      // Ingredients & Weighing
      const ingredientRows = batch.ingredients.map((item) => {
        const quantity = resolveIngredientQuantity(
          item as unknown as BatchIngredientLike
        );
        return {
        step: item.stepSequence,
        type: item.stepType,
        batchType: item.batchType,
        ingredient: item.ingredientName,
        material: item.materialName,
        expected: quantity.expected,
        actual: quantity.actual ?? '-',
        tolerance: item.tolerance ?? '-',
        unit: quantity.unit,
        status: item.status,
        grn:
          (
            grnNumbersByIngredient.get(
              `${batch.batchNumber}|${item.stepSequence ?? '-'}|${item.ingredientName}`
            ) ?? []
          ).join(', ') || '-',
        weighedAt: item.weighedAt ?? '-',
        completedAt: item.completedAt ?? '-',
        };
      });

      tables.push({
        title: `3. Batch ${batch.batchNumber} - Ingredients & Weighing`,
        columns: [
          { header: 'Step', key: 'step', width: 0.6, align: 'center' },
          { header: 'Type', key: 'type', width: 0.8 },
          { header: 'Batch Type', key: 'batchType', width: 0.9 },
          { header: 'Ingredient', key: 'ingredient', width: 1.4 },
          { header: 'Material', key: 'material', width: 1.3 },
          { header: 'GR No.', key: 'grn', width: 1.1 },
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

      // Inward GR numbers for each ingredient of this batch
      const batchGrnRows = ingredientGrnRows.filter(
        (row) => row.batchNumber === batch.batchNumber
      );

      if (batchGrnRows.length > 0) {
        tables.push({
          title: `Batch ${batch.batchNumber} - Inward GR Numbers Used`,
          note: 'GR quantities are derived from inward lots using FIFO (earliest expiry first) allocation, the same split shown in the process-tracking ingredient details.',
          columns: [
            { header: 'Step', key: 'step', width: 0.6, align: 'center' },
            { header: 'Ingredient', key: 'ingredient', width: 1.4 },
            { header: 'Material', key: 'material', width: 1.2 },
            { header: 'GR No.', key: 'grnNumber', width: 1.1 },
            { header: 'GR Date', key: 'grnDate', width: 0.9 },
            { header: 'Inward Batch', key: 'inwardBatch', width: 0.9 },
            { header: 'Supplier', key: 'supplier', width: 1.2 },
            { header: 'Mfg Date', key: 'mfgDate', width: 0.8 },
            { header: 'Exp Date', key: 'expDate', width: 0.8 },
            { header: 'Qty Used', key: 'quantity', width: 0.7, align: 'right' },
            { header: 'Unit', key: 'unit', width: 0.5, align: 'center' },
          ],
          rows: batchGrnRows,
        });
      }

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

      // Batch parameter tables (batch scope only) sit between the process
      // execution and the QC inspection sections.
      if (scope === 'batch') {
        pushParameterTable(
          batch.batchNumber,
          'MASTER',
          'Master Batch Parameters'
        );
        pushParameterTable(batch.batchNumber, 'FINAL', 'Final Batch Parameters');
      }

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

    // Keep every section numbered in the order it appears, so the batch report
    // never jumps (e.g. 3. Ingredients followed by 7. Inward GR Numbers).
    const numberedTables = tables.map((table, index) => ({
      ...table,
      title: `${index + 1}. ${table.title.replace(/^\d+\.\s*/, '')}`,
    }));

    return {
      title: scope === 'batch' ? 'Batch Report' : 'Execution Traceability Report',
      subtitle:
        scope === 'batch'
          ? `Batch ${batchNumber} report - ${execution.executionCode ?? executionCode}`
          : `End-to-end execution report - ${execution.executionCode ?? executionCode}`,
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
      tables: numberedTables,
    };
  }
}