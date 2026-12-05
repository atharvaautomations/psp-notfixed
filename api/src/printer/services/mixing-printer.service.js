"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MixingPrinterService = void 0;
const common_1 = require("@nestjs/common");
const tsc_printer_client_1 = require("../transport/tsc-printer.client");
const mixing_template_1 = require("../tspl/mixing.template");
const printer_config_1 = require("../config/printer.config");
const prisma_service_1 = require("../../prisma/prisma.service");
let MixingPrinterService = class MixingPrinterService {
    constructor(tscPrinterClient, prisma) {
        this.tscPrinterClient = tscPrinterClient;
        this.prisma = prisma;
    }
    async printMasterBatch(data) {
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
            throw new common_1.NotFoundException(`Master Batch not found for QR: ${data.qrId}`);
        }
        const completedAt = masterBatch.createdAt;
        const execution = masterBatch.executionBatch?.execution;
        const tspl = (0, mixing_template_1.buildMixingLabel)({
            ...data,
            labelType: 'MASTER',
            completedAt,
            recipeCode: execution?.recipeCode ?? masterBatch.recipe?.recipeCode ?? data.recipeCode,
            batchNumber: masterBatch.executionBatch?.batchNumber ?? data.batchNumber,
            productionBatchNumber: execution?.productionBatchNumber ?? undefined,
            compoundName: firstValue(masterBatch.recipe?.masterBatchCompoundName, masterBatch.executionBatch?.finalBatch?.labelInfo?.[0]?.compoundName),
            mixingDate: formatDate(completedAt),
            mixingTime: formatTime(completedAt),
            expiryDate: execution?.masterBatchExpiringDate
                ? formatDate(execution.masterBatchExpiringDate)
                : undefined,
        });
        const printer = printer_config_1.PRINTERS.mixing;
        await this.tscPrinterClient.send(printer.ip, printer.port, tspl);
    }
    async printFinalBatch(data) {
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
            throw new common_1.NotFoundException(`Final Batch not found for QR: ${data.qrId}`);
        }
        const completedAt = finalBatch.mixingCompletedAt ?? finalBatch.createdAt;
        const mixingDate = completedAt ? formatDate(completedAt) : '';
        const mixingTime = completedAt ? formatTime(completedAt) : '';
        const tspl = (0, mixing_template_1.buildMixingLabel)({
            ...data,
            labelType: 'FINAL',
            completedAt: finalBatch.createdAt,
            productionBatchNumber: finalBatch.executionBatch?.execution?.productionBatchNumber ?? undefined,
            compoundName: firstValue(finalBatch.executionBatch?.execution?.recipe?.finalBatchCompoundName, finalBatch.labelInfo?.[0]?.compoundName),
            mixingDate,
            mixingTime,
            shift: finalBatch.shift ?? undefined,
            expiryDate: finalBatch.expiryDate ? formatDate(finalBatch.expiryDate) : undefined,
        });
        const printer = printer_config_1.PRINTERS.mixing;
        await this.tscPrinterClient.send(printer.ip, printer.port, tspl);
    }
};
exports.MixingPrinterService = MixingPrinterService;
exports.MixingPrinterService = MixingPrinterService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [tsc_printer_client_1.TscPrinterClient,
        prisma_service_1.PrismaService])
], MixingPrinterService);
/**
 * Returns the first non-empty value, so the label still shows a compound when
 * the recipe field was left blank but the QC label info has one.
 */
function firstValue(...values) {
    for (const value of values) {
        if (value && value.trim()) {
            return value.trim();
        }
    }
    return undefined;
}
function formatDate(value) {
    const date = new Date(value);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
}
function formatTime(value) {
    const date = new Date(value);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
}
