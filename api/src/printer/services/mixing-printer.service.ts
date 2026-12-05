import { Injectable, NotFoundException } from '@nestjs/common';

import { TscPrinterClient } from '../transport/tsc-printer.client';
import { buildMixingLabel } from '../tspl/mixing.template';
import { MixingLabelData } from '../types/mixing-label-data';
import { PRINTERS } from '../config/printer.config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class MixingPrinterService {
  constructor(
    private readonly tscPrinterClient: TscPrinterClient,
    private readonly prisma: PrismaService
  ) {}

  async printMasterBatch(
    data: Omit<MixingLabelData, 'labelType' | 'completedAt'>
  ): Promise<void> {
    const masterBatch = await this.prisma.masterBatch.findUnique({
      where: {
        qrId: data.qrId,
      },
      select: {
        createdAt: true,
        recipe: {
          select: {
            recipeCode: true,
            masterBatchCompoundName: true,
          },
        },
        executionBatch: {
          select: {
            batchNumber: true,
            finalBatch: {
              select: {
                labelInfo: {
                  select: { compoundName: true },
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                },
              },
            },
            execution: {
              select: {
                recipeCode: true,
                productionBatchNumber: true,
                masterBatchExpiringDate: true,
              },
            },
          },
        },
      },
    });

    if (!masterBatch) {
      throw new NotFoundException(
        `Master Batch not found for QR: ${data.qrId}`
      );
    }

    const completedAt = masterBatch.createdAt;
    const execution = masterBatch.executionBatch?.execution;

    const tspl = buildMixingLabel({
      ...data,
      labelType: 'MASTER',
      completedAt,
      recipeCode:
        execution?.recipeCode ??
        masterBatch.recipe?.recipeCode ??
        data.recipeCode,
      batchNumber: masterBatch.executionBatch?.batchNumber ?? data.batchNumber,
      productionBatchNumber: execution?.productionBatchNumber ?? undefined,
      compoundName: firstValue(
        masterBatch.recipe?.masterBatchCompoundName,
        masterBatch.executionBatch?.finalBatch?.labelInfo?.[0]?.compoundName
      ),
      mixingDate: formatDate(completedAt),
      mixingTime: formatTime(completedAt),
      expiryDate: execution?.masterBatchExpiringDate
        ? formatDate(execution.masterBatchExpiringDate)
        : undefined,
    });

    const printer = PRINTERS.mixing;

    await this.tscPrinterClient.send(printer.ip, printer.port, tspl);
  }

  async printFinalBatch(
    data: Omit<MixingLabelData, 'labelType' | 'completedAt' | 'productionBatchNumber' | 'compoundName' | 'mixingDate' | 'mixingTime' | 'shift' | 'expiryDate'>
  ): Promise<void> {
    const finalBatch = await this.prisma.finalBatch.findUnique({
      where: {
        qrId: data.qrId,
      },
      select: {
        createdAt: true,
        mixingCompletedAt: true,
        shift: true,
        expiryDate: true,
        labelInfo: {
          select: { compoundName: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        executionBatch: {
          select: {
            execution: {
              select: {
                productionBatchNumber: true,
                recipe: {
                  select: {
                    finalBatchCompoundName: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!finalBatch) {
      throw new NotFoundException(`Final Batch not found for QR: ${data.qrId}`);
    }

    const completedAt = finalBatch.mixingCompletedAt ?? finalBatch.createdAt;
    const mixingDate = completedAt ? formatDate(completedAt) : '';
    const mixingTime = completedAt ? formatTime(completedAt) : '';

    const tspl = buildMixingLabel({
      ...data,
      labelType: 'FINAL',
      completedAt: finalBatch.createdAt,
      productionBatchNumber: finalBatch.executionBatch?.execution?.productionBatchNumber ?? undefined,
      compoundName: firstValue(
        finalBatch.executionBatch?.execution?.recipe?.finalBatchCompoundName,
        finalBatch.labelInfo?.[0]?.compoundName
      ),
      mixingDate,
      mixingTime,
      shift: finalBatch.shift ?? undefined,
      expiryDate: finalBatch.expiryDate ? formatDate(finalBatch.expiryDate) : undefined,
    });

    const printer = PRINTERS.mixing;

    await this.tscPrinterClient.send(printer.ip, printer.port, tspl);
  }
}

/**
 * Returns the first non-empty value, so the label still shows a compound when
 * the recipe field was left blank but the QC label info has one.
 */
function firstValue(
  ...values: (string | null | undefined)[]
): string | undefined {
  for (const value of values) {
    if (value && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function formatDate(value: Date | string): string {
  const date = new Date(value);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

function formatTime(value: Date | string): string {
  const date = new Date(value);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}
