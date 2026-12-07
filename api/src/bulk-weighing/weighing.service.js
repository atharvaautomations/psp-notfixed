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
exports.WeighingService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const plc_payload_builder_1 = require("./utils/plc-payload.builder");
let WeighingService = class WeighingService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async scan(dto) {
        console.log('QR Received:', JSON.stringify(dto.qrId));
        return this.prisma.$transaction(async (tx) => {
            const executionIngredient = await tx.executionIngredient.findUnique({
                where: {
                    qrId: dto.qrId,
                },
                include: {
                    ingredient: {
                        include: {
                            bins: true,
                        },
                    },
                    recipeStep: true,
                    executionBatch: {
                        include: {
                            execution: {
                                include: {
                                    recipe: true,
                                },
                            },
                            ingredients: {
                                include: {
                                    ingredient: true,
                                },
                            },
                        },
                    },
                },
            });
            console.log(executionIngredient);
            if (!executionIngredient) {
                throw new common_1.NotFoundException('Invalid QR Code.');
            }
            // Reject if ingredient already completed
            if (executionIngredient.actualQuantity !== null) {
                throw new common_1.BadRequestException('Ingredient already completed.');
            }
            const batch = executionIngredient.executionBatch;
            // Check whether this is the first scan of this batch
            const scannedCount = await tx.executionIngredient.count({
                where: {
                    executionBatchId: batch.id,
                    weighedAt: {
                        not: null,
                    },
                },
            });
            const isFirstScanOfBatch = scannedCount === 0;
            // Status update only:
            // first weighing scan means this batch/execution has started.
            if (isFirstScanOfBatch) {
                if (batch.status === client_1.BatchExecutionStatus.PENDING) {
                    await tx.executionBatch.update({
                        where: {
                            id: batch.id,
                        },
                        data: {
                            status: client_1.BatchExecutionStatus.RUNNING,
                            startedAt: batch.startedAt ?? new Date(),
                        },
                    });
                }
                if (batch.execution.status === client_1.ExecutionStatus.PENDING) {
                    await tx.execution.update({
                        where: {
                            id: batch.execution.id,
                        },
                        data: {
                            status: client_1.ExecutionStatus.RUNNING,
                        },
                    });
                }
            }
            const plcPayload = (0, plc_payload_builder_1.buildPlcPayload)(executionIngredient, isFirstScanOfBatch);
            // Mark ingredient as scanned
            await tx.executionIngredient.update({
                where: {
                    id: executionIngredient.id,
                },
                data: {
                    status: client_1.IngredientExecutionStatus.WEIGHED,
                    weighedAt: new Date(),
                },
            });
            return {
                success: true,
                payload: plcPayload,
            };
        });
    }
    async complete(dto) {
        return this.prisma.$transaction(async (tx) => {
            const executionIngredient = await tx.executionIngredient.findUnique({
                where: {
                    qrId: dto.qrId,
                },
                include: {
                    executionBatch: true,
                    ingredient: {
                        include: {
                            bins: true,
                        },
                    },
                },
            });
            if (!executionIngredient) {
                throw new common_1.NotFoundException('Invalid QR Code.');
            }
            // Prevent duplicate weighing and duplicate stock deduction.
            if (executionIngredient.actualQuantity !== null) {
                throw new common_1.BadRequestException('Ingredient already consumed.');
            }
            if (dto.weight <= 0) {
                throw new common_1.BadRequestException('Invalid actual weight.');
            }
            const bin = executionIngredient.ingredient.bins[0];
            if (!bin) {
                throw new common_1.NotFoundException(`No bin assigned for ingredient ${executionIngredient.ingredientName}.`);
            }
            // PLC weighing quantity is in grams, while every quantity in this system
            // (expected quantity, bin stock, reports) is in KG. Convert once here and
            // use the KG value for all further calculations and storage.
            const consumedKg = Math.round((Number(dto.weight) / 1000) * 1000) / 1000;
            // Minimum-quantity protection: a weighing may not take the bin below its
            // configured minimum. The conditional update below re-checks this
            // atomically so two concurrent weighings cannot both pass the check.
            const minQuantity = Math.max(0, Number(bin.minQuantity) || 0);
            const availableKg = Number(bin.currentQuantity) || 0;
            const usableKg = availableKg - minQuantity;
            if (consumedKg > usableKg) {
                throw new common_1.BadRequestException(`Insufficient usable quantity for ingredient ${executionIngredient.ingredientName} in bin ${bin.binNumber}. ` +
                    `Available: ${availableKg} KG, Minimum required in bin: ${minQuantity} KG, ` +
                    `Usable: ${Math.max(0, usableKg)} KG, Required: ${consumedKg} KG.`);
            }
            const newBinQuantity = availableKg - consumedKg;
            // Store actual weighing quantity in KG, matching the expected quantity.
            await tx.executionIngredient.update({
                where: {
                    id: executionIngredient.id,
                },
                data: {
                    actualQuantity: consumedKg,
                    completedAt: new Date(),
                    status: client_1.IngredientExecutionStatus.WEIGHED,
                },
            });
            // Deduct actual consumed quantity from physical bin stock. The guard in
            // the where clause makes the deduction atomic under concurrency.
            const deducted = await tx.binAssignment.updateMany({
                where: {
                    id: bin.id,
                    currentQuantity: { gte: consumedKg + minQuantity },
                },
                data: {
                    currentQuantity: { decrement: consumedKg },
                },
            });
            if (deducted.count === 0) {
                const latest = await tx.binAssignment.findUnique({
                    where: { id: bin.id },
                    select: { binNumber: true, currentQuantity: true, minQuantity: true },
                });
                const latestAvailable = Number(latest?.currentQuantity) || 0;
                const latestMin = Math.max(0, Number(latest?.minQuantity) || 0);
                throw new common_1.BadRequestException(`Insufficient usable quantity for ingredient ${executionIngredient.ingredientName} in bin ${latest?.binNumber ?? bin.binNumber}. ` +
                    `Available: ${latestAvailable} KG, Minimum required in bin: ${latestMin} KG, ` +
                    `Usable: ${Math.max(0, latestAvailable - latestMin)} KG, Required: ${consumedKg} KG.`);
            }
            const pendingWeighingIngredients = await tx.executionIngredient.count({
                where: {
                    executionBatchId: executionIngredient.executionBatchId,
                    actualQuantity: null,
                },
            });
            const weighingCompleted = pendingWeighingIngredients === 0;
            console.log(`Bin ${bin.binNumber}: deducted ${consumedKg} KG. ` +
                `Previous: ${bin.currentQuantity} KG, Current: ${newBinQuantity} KG`);
            return {
                success: true,
                weighingCompleted,
                consumedKg,
                binNumber: bin.binNumber,
                currentBinQuantity: newBinQuantity,
            };
        });
    }
    async findAllExecutions(user) {
        // Operators only see executions assigned to them via the Scheduling module.
        const where = user?.role === client_1.UserRole.OPERATOR
            ? { schedules: { some: { operatorId: Number(user.id) } } }
            : undefined;
        const executions = await this.prisma.execution.findMany({
            where,
            orderBy: {
                createdAt: 'desc',
            },
            include: {
                schedules: {
                    where: {
                        status: { in: [client_1.ScheduleStatus.PENDING, client_1.ScheduleStatus.EXPIRED] },
                    },
                    orderBy: { scheduleDate: 'asc' },
                },
            },
        });
        return executions.map((execution) => {
            // Prefer a still-pending schedule; fall back to an expired one so the
            // weighing list can surface expiry even after statuses were refreshed.
            const schedule = execution.schedules.find((s) => s.status === client_1.ScheduleStatus.PENDING) ??
                execution.schedules.find((s) => s.status === client_1.ScheduleStatus.EXPIRED) ??
                null;
            return {
                id: execution.id,
                executionCode: execution.executionCode,
                recipeId: execution.recipeId,
                recipeName: execution.recipeName,
                totalBatches: execution.totalBatches,
                status: execution.status,
                createdAt: execution.createdAt,
                scheduledDate: schedule
                    ? new Date(schedule.scheduleDate).toISOString().split('T')[0]
                    : null,
                scheduleStatus: schedule?.status ?? null,
            };
        });
    }
    async getFinalBatchQrs(executionId) {
        const finalBatches = await this.prisma.finalBatch.findMany({
            where: {
                executionBatch: {
                    executionId,
                },
            },
            include: {
                executionBatch: true,
                recipe: true,
            },
            orderBy: {
                executionBatch: {
                    batchNumber: 'asc',
                },
            },
        });
        return finalBatches.map((fb) => ({
            id: fb.id,
            qrId: fb.qrId,
            batchNumber: fb.executionBatch.batchNumber,
            recipeCode: fb.recipe.recipeCode,
            recipeName: fb.recipe.name,
            shift: fb.shift,
            expiryDate: fb.expiryDate,
            mixingCompletedAt: fb.mixingCompletedAt,
            status: fb.status,
        }));
    }
};
exports.WeighingService = WeighingService;
exports.WeighingService = WeighingService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], WeighingService);
