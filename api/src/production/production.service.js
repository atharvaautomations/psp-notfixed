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
exports.ProductionService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const activity_log_service_1 = require("../activity-log/activity-log.service");
const client_1 = require("@prisma/client");
let ProductionService = class ProductionService {
    constructor(prisma, activityLog) {
        this.prisma = prisma;
        this.activityLog = activityLog;
    }
    async safeLog(data) {
        try {
            await this.activityLog.log(data);
        }
        catch (error) {
            // Logging must never break QR scanning.
            console.error('Activity log failed for production scan:', error);
        }
    }
    async scanQr(qrId) {
        try {
            const result = await this.prisma.$transaction(async (tx) => {
                const qr = await tx.inwardQrCode.findUnique({
                    where: { qrId },
                    include: {
                        inward: true,
                    },
                });
                if (!qr) {
                    throw new common_1.NotFoundException('Invalid QR ID');
                }
                if (qr.state !== client_1.QrState.ISSUED) {
                    throw new common_1.BadRequestException('QR must be in ISSUED state to consume.');
                }
                const materialName = qr.inward.materialName;
                const ingredient = await tx.ingredient.findFirst({
                    where: { materialName },
                });
                if (!ingredient) {
                    throw new common_1.NotFoundException(`No ingredient mapping found for ${materialName}.`);
                }
                const bin = await tx.binAssignment.findUnique({
                    where: {
                        ingredientId: ingredient.id,
                    },
                });
                if (!bin) {
                    throw new common_1.NotFoundException(`No bin assigned for ingredient ${ingredient.ingredientCode}.`);
                }
                // Inward/bin stock is maintained in KG.
                const bagWeightKg = qr.inward.bagWeight || 0;
                if (bagWeightKg <= 0) {
                    throw new common_1.BadRequestException(`Invalid bag weight for QR ${qrId}.`);
                }
                const newQty = bin.currentQuantity + bagWeightKg;
                if (newQty > bin.maxQuantity) {
                    throw new common_1.BadRequestException(`Cannot add ${bagWeightKg} KG to bin ${bin.binNumber}. Exceeds max capacity (${bin.maxQuantity} KG).`);
                }
                // Update bin quantity first inside the same transaction.
                await tx.binAssignment.update({
                    where: {
                        id: bin.id,
                    },
                    data: {
                        currentQuantity: newQty,
                    },
                });
                // Mark QR consumed only if both scans are complete (outward + production).
                // If only production scan happened without outward, keep it printable.
                const qrBefore = await tx.inwardQrCode.findUnique({
                    where: { qrId },
                    select: { state: true, scannedAtOutward: true },
                });
                await tx.inwardQrCode.update({
                    where: {
                        qrId,
                    },
                    data: {
                        state: qrBefore?.state === client_1.QrState.ISSUED || qrBefore?.scannedAtOutward
                            ? client_1.QrState.CONSUMED
                            : client_1.QrState.ISSUED,
                        scannedAtProduction: new Date(),
                    },
                });
                const binNumber = Number(bin.binNumber.replace('B', ''));
                return {
                    message: `QR ${qrId} consumed successfully and ${bagWeightKg} KG added to ${bin.binNumber}.`,
                    binNumber,
                    newQuantity: newQty,
                    ingredient: ingredient.name || ingredient.ingredientCode,
                };
            });
            await this.safeLog({
                moduleType: 'production',
                activityType: 'qr_scan',
                qrId,
                binNumber: String(result.binNumber),
                status: 'Success',
                metadata: {
                    binNumber: result.binNumber,
                    newQuantity: result.newQuantity,
                    ingredient: result.ingredient,
                },
            });
            return result;
        }
        catch (error) {
            await this.safeLog({
                moduleType: 'production',
                activityType: 'qr_scan',
                qrId,
                status: 'Failed',
                errorMessage: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
};
exports.ProductionService = ProductionService;
exports.ProductionService = ProductionService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        activity_log_service_1.ActivityLogService])
], ProductionService);
