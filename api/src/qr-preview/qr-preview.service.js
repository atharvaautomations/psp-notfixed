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
exports.QrPreviewService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
let QrPreviewService = class QrPreviewService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async findByQrId(qrId) {
        const cleanQrId = qrId.trim();
        // ------------------------------------------------
        // 1. INWARD MATERIAL QR
        // ------------------------------------------------
        const inwardQr = await this.prisma.inwardQrCode.findUnique({
            where: {
                qrId: cleanQrId,
            },
            include: {
                inward: true,
            },
        });
        if (inwardQr) {
            const outward = inwardQr.outwardId
                ? await this.prisma.outwardEntry.findUnique({
                    where: {
                        id: inwardQr.outwardId,
                    },
                })
                : null;
            return {
                type: 'INWARD_MATERIAL',
                qrId: inwardQr.qrId,
                status: inwardQr.state,
                materialName: inwardQr.inward.materialName,
                supplierName: inwardQr.inward.supplierName,
                batchNumber: inwardQr.inward.batchNumber,
                inwardQuantity: inwardQr.inward.quantity,
                unit: inwardQr.inward.unit,
                bagWeight: inwardQr.inward.bagWeight,
                bagNumber: inwardQr.bagNo,
                manufacturingDate: inwardQr.inward.mfgDate,
                expiryDate: inwardQr.inward.expDate,
                inwardDate: inwardQr.inward.createdAt,
                outward: outward
                    ? {
                        outwardId: outward.id,
                        quantity: outward.quantity,
                        issuedTo: outward.issuedTo,
                        purpose: outward.purpose,
                        date: outward.date,
                        status: outward.status,
                    }
                    : null,
                scannedAtOutward: inwardQr.scannedAtOutward,
                scannedAtProduction: inwardQr.scannedAtProduction,
                consumedAt: inwardQr.consumedAt,
            };
        }
        // ------------------------------------------------
        // 2. EXECUTION INGREDIENT QR
        // ------------------------------------------------
        const executionIngredient = await this.prisma.executionIngredient.findUnique({
            where: {
                qrId: cleanQrId,
            },
            include: {
                executionBatch: {
                    include: {
                        execution: true,
                    },
                },
            },
        });
        if (executionIngredient) {
            return {
                type: 'EXECUTION_INGREDIENT',
                qrId: executionIngredient.qrId,
                status: executionIngredient.status,
                ingredientName: executionIngredient.ingredientName,
                ingredientCode: executionIngredient.ingredientCode,
                materialName: executionIngredient.materialName,
                ingredientType: executionIngredient.ingredientType,
                executionCode: executionIngredient.executionBatch.execution.executionCode,
                recipeCode: executionIngredient.executionBatch.execution.recipeCode,
                recipeName: executionIngredient.executionBatch.execution.recipeName,
                batchNumber: executionIngredient.executionBatch.batchNumber,
                batchType: executionIngredient.batchType,
                process: executionIngredient.stepType,
                sequence: executionIngredient.stepSequence,
                expectedQuantity: executionIngredient.expectedQuantity,
                actualQuantity: executionIngredient.actualQuantity,
                tolerance: executionIngredient.tolerance,
                weighedAt: executionIngredient.weighedAt,
                completedAt: executionIngredient.completedAt,
                kneaderScanned: executionIngredient.kneaderScanned,
                mixingScanned: executionIngredient.mixingScanned,
            };
        }
        // ------------------------------------------------
        // 3. MASTER BATCH QR
        // ------------------------------------------------
        const masterBatch = await this.prisma.masterBatch.findUnique({
            where: {
                qrId: cleanQrId,
            },
            include: {
                recipe: true,
                executionBatch: {
                    include: {
                        execution: true,
                    },
                },
            },
        });
        if (masterBatch) {
            return {
                type: 'MASTER_BATCH',
                qrId: masterBatch.qrId,
                status: masterBatch.status,
                recipeCode: masterBatch.recipe.recipeCode,
                recipeName: masterBatch.recipe.name,
                executionCode: masterBatch.executionBatch.execution.executionCode,
                batchNumber: masterBatch.executionBatch.batchNumber,
                createdAt: masterBatch.createdAt,
                consumedAt: masterBatch.consumedAt,
            };
        }
        // ------------------------------------------------
        // 4. FINAL BATCH QR
        // ------------------------------------------------
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: {
                qrId: cleanQrId,
            },
            include: {
                recipe: true,
                executionBatch: {
                    include: {
                        execution: true,
                    },
                },
            },
        });
        if (finalBatch) {
            return {
                type: 'FINAL_BATCH',
                qrId: finalBatch.qrId,
                status: finalBatch.status,
                recipeCode: finalBatch.recipe.recipeCode,
                recipeName: finalBatch.recipe.name,
                executionCode: finalBatch.executionBatch.execution.executionCode,
                batchNumber: finalBatch.executionBatch.batchNumber,
                createdAt: finalBatch.createdAt,
                consumedAt: finalBatch.consumedAt,
            };
        }
        // ------------------------------------------------
        // NOT FOUND
        // ------------------------------------------------
        throw new common_1.NotFoundException(`No record found for QR ID ${cleanQrId}`);
    }
};
exports.QrPreviewService = QrPreviewService;
exports.QrPreviewService = QrPreviewService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], QrPreviewService);
