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
exports.MixingService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const mixing_response_type_1 = require("./types/mixing-response.type");
const client_1 = require("@prisma/client");
const shift_calculator_1 = require("../common/utils/shift-calculator");
let MixingService = class MixingService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async scanMasterBatch(dto) {
        const masterBatch = await this.prisma.masterBatch.findUnique({
            where: {
                qrId: dto.qrId,
            },
            include: {
                recipe: {
                    include: {
                        steps: {
                            orderBy: {
                                sequenceNumber: 'asc',
                            },
                        },
                    },
                },
                executionBatch: {
                    include: {
                        mixingExecution: true,
                        execution: {
                            select: {
                                id: true,
                            },
                        },
                        ingredients: {
                            include: {
                                ingredient: true,
                                recipeStep: true,
                            },
                            orderBy: {
                                plcIngredientIndex: 'asc',
                            },
                        },
                    },
                },
            },
        });
        if (!masterBatch) {
            return {
                result: mixing_response_type_1.MixingResult.MASTER_BATCH_NOT_FOUND,
            };
        }
        if (masterBatch.status === client_1.MasterBatchStatus.CONSUMED) {
            return {
                result: mixing_response_type_1.MixingResult.MASTER_BATCH_ALREADY_USED,
            };
        }
        // Check 24-hour restriction for Master-to-Final Batch transition
        if (masterBatch.consumedAt) {
            const masterBatchCompletedAt = new Date(masterBatch.consumedAt);
            const now = new Date();
            const hoursElapsed = (now.getTime() - masterBatchCompletedAt.getTime()) / (1000 * 60 * 60);
            if (hoursElapsed < 24) {
                const remainingHours = Math.ceil(24 - hoursElapsed);
                return {
                    result: mixing_response_type_1.MixingResult.MASTER_BATCH_NOT_ELIGIBLE,
                    remainingHours,
                    eligibleAt: new Date(masterBatchCompletedAt.getTime() + 24 * 60 * 60 * 1000),
                };
            }
        }
        const mixingExecution = masterBatch.executionBatch.mixingExecution;
        if (!mixingExecution) {
            throw new common_1.NotFoundException('Mixing execution not found.');
        }
        if (mixingExecution.status === client_1.MixingExecutionStatus.COMPLETED) {
            return {
                result: mixing_response_type_1.MixingResult.PROCESS_ALREADY_DONE,
            };
        }
        await this.prisma.mixingExecution.update({
            where: {
                executionBatchId: masterBatch.executionBatchId,
            },
            data: {
                currentBatchType: 'FINAL_BATCH',
                currentStageSequence: 1,
                recipeWritten: false,
                status: client_1.MixingExecutionStatus.IN_PROGRESS,
            },
        });
        await this.prisma.executionBatch.update({
            where: {
                id: masterBatch.executionBatchId,
            },
            data: {
                status: client_1.BatchExecutionStatus.RUNNING,
                mixingStatus: client_1.BatchProcessStatus.RUNNING,
            },
        });
        await this.prisma.execution.update({
            where: {
                id: masterBatch.executionBatch.executionId,
            },
            data: {
                status: client_1.ExecutionStatus.RUNNING,
            },
        });
        await this.prisma.masterBatch.update({
            where: {
                id: masterBatch.id,
            },
            data: {
                status: client_1.MasterBatchStatus.CONSUMED,
            },
        });
        const mixingSteps = masterBatch.recipe.steps.filter((step) => step.stepType === client_1.StepType.MIXING && step.batchType === 'FINAL_BATCH');
        return {
            result: mixing_response_type_1.MixingResult.VALID,
            executionBatchId: masterBatch.executionBatchId,
            recipeName: masterBatch.recipe.recipeCode,
            totalStages: mixingSteps.length,
            writeRecipe: !mixingExecution.recipeWritten,
        };
    }
    async scanIngredient(dto) {
        return this.prisma.$transaction(async (tx) => {
            const executionIngredient = await tx.executionIngredient.findUnique({
                where: {
                    qrId: dto.qrId,
                },
                include: {
                    recipeStep: true,
                    ingredient: {
                        include: {
                            bins: true,
                        },
                    },
                    executionBatch: {
                        include: {
                            mixingExecution: true,
                            execution: {
                                include: {
                                    recipe: {
                                        include: {
                                            steps: {
                                                include: {
                                                    ingredients: true,
                                                },
                                                orderBy: {
                                                    sequenceNumber: 'asc',
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                            ingredients: {
                                include: {
                                    recipeStep: true,
                                    ingredient: true,
                                },
                                orderBy: {
                                    plcIngredientIndex: 'asc',
                                },
                            },
                        },
                    },
                },
            });
            /*
             * QR NOT FOUND
             */
            if (!executionIngredient) {
                return {
                    result: mixing_response_type_1.MixingResult.WRONG_QR,
                };
            }
            const batch = executionIngredient.executionBatch;
            let mixingExecution = batch.mixingExecution;
            if (!mixingExecution) {
                throw new common_1.NotFoundException('Mixing execution not found.');
            }
            if (mixingExecution.status === client_1.MixingExecutionStatus.COMPLETED) {
                return {
                    result: mixing_response_type_1.MixingResult.PROCESS_ALREADY_DONE,
                };
            }
            const currentStage = batch.execution.recipe.steps.find((step) => step.stepType === client_1.StepType.MIXING &&
                step.batchType === mixingExecution?.currentBatchType &&
                step.sequenceNumber === mixingExecution?.currentStageSequence);
            if (!currentStage) {
                return {
                    result: mixing_response_type_1.MixingResult.PROCESS_ALREADY_DONE,
                };
            }
            if (executionIngredient.recipeStepId !== currentStage.id) {
                return {
                    result: mixing_response_type_1.MixingResult.WRONG_STAGE,
                };
            }
            let writeRecipe = false;
            if (!mixingExecution.recipeWritten &&
                (mixingExecution.currentBatchType === 'MASTER_BATCH' ||
                    mixingExecution.currentBatchType === 'FINAL_BATCH')) {
                mixingExecution = await tx.mixingExecution.update({
                    where: {
                        executionBatchId: batch.id,
                    },
                    data: {
                        status: client_1.MixingExecutionStatus.IN_PROGRESS,
                        recipeWritten: true,
                    },
                });
                writeRecipe = true;
            }
            if (!mixingExecution.recipeWritten) {
                return {
                    result: mixing_response_type_1.MixingResult.WRONG_BATCH,
                };
            }
            if (executionIngredient.actualQuantity === null) {
                return {
                    result: mixing_response_type_1.MixingResult.WEIGH_NOT_DONE,
                };
            }
            if (executionIngredient.status === client_1.IngredientExecutionStatus.CONSUMED) {
                return {
                    result: mixing_response_type_1.MixingResult.PROCESS_ALREADY_DONE,
                };
            }
            if (executionIngredient.mixingScanned) {
                return {
                    result: mixing_response_type_1.MixingResult.DUPLICATE_SCAN,
                };
            }
            await tx.executionBatch.update({
                where: {
                    id: batch.id,
                },
                data: {
                    status: client_1.BatchExecutionStatus.RUNNING,
                    mixingStatus: client_1.BatchProcessStatus.RUNNING,
                    startedAt: batch.startedAt ?? new Date(),
                },
            });
            await tx.execution.update({
                where: {
                    id: batch.executionId,
                },
                data: {
                    status: client_1.ExecutionStatus.RUNNING,
                },
            });
            await tx.executionIngredient.update({
                where: {
                    id: executionIngredient.id,
                },
                data: {
                    mixingScanned: true,
                },
            });
            const currentStageIngredients = batch.ingredients.filter((ingredient) => ingredient.recipeStepId === currentStage.id);
            const scannedCount = await tx.executionIngredient.count({
                where: {
                    executionBatchId: batch.id,
                    recipeStepId: currentStage.id,
                    mixingScanned: true,
                },
            });
            const totalIngredients = currentStageIngredients.length;
            const allScanned = scannedCount === totalIngredients;
            const isFirstIngredient = scannedCount === 1;
            const stageTime = currentStage.timerSeconds;
            const currentStageNumber = currentStage.sequenceNumber;
            const totalStages = batch.execution.recipe.steps.filter((step) => step.stepType === client_1.StepType.MIXING &&
                step.batchType === mixingExecution.currentBatchType).length;
            return {
                result: mixing_response_type_1.MixingResult.VALID,
                executionBatchId: batch.id,
                recipeName: batch.execution.recipe.recipeCode,
                currentStageId: currentStage.id,
                currentStage: currentStageNumber,
                stageTime,
                firstIngredient: isFirstIngredient,
                readyToStart: allScanned,
                scanNext: !allScanned,
                writeRecipe,
                totalStages,
            };
        });
    }
    async completeStage(dto) {
        return this.prisma.$transaction(async (tx) => {
            const batch = await tx.executionBatch.findUnique({
                where: {
                    id: dto.executionBatchId,
                },
                include: {
                    mixingExecution: true,
                    masterBatch: true,
                    execution: {
                        include: {
                            recipe: {
                                include: {
                                    steps: {
                                        orderBy: {
                                            sequenceNumber: 'asc',
                                        },
                                    },
                                },
                            },
                        },
                    },
                    ingredients: {
                        include: {
                            recipeStep: true,
                        },
                    },
                },
            });
            if (!batch) {
                throw new common_1.NotFoundException('Execution batch not found.');
            }
            if (!batch.mixingExecution) {
                throw new common_1.NotFoundException('Mixing execution not found.');
            }
            const mixingExecution = batch.mixingExecution;
            const currentStage = batch.execution.recipe.steps.find((step) => step.stepType === client_1.StepType.MIXING &&
                step.batchType === mixingExecution.currentBatchType &&
                step.sequenceNumber === mixingExecution.currentStageSequence);
            if (!currentStage) {
                throw new common_1.NotFoundException('Current mixing stage not found.');
            }
            const pendingScans = await tx.executionIngredient.count({
                where: {
                    executionBatchId: batch.id,
                    recipeStepId: currentStage.id,
                    mixingScanned: false,
                    status: client_1.IngredientExecutionStatus.WEIGHED,
                },
            });
            if (pendingScans > 0) {
                throw new common_1.BadRequestException('All ingredients of the current stage have not been scanned.');
            }
            await tx.executionIngredient.updateMany({
                where: {
                    executionBatchId: batch.id,
                    recipeStepId: currentStage.id,
                },
                data: {
                    status: client_1.IngredientExecutionStatus.CONSUMED,
                    mixingScanned: false,
                },
            });
            const nextStage = batch.execution.recipe.steps.find((step) => step.stepType === client_1.StepType.MIXING &&
                step.batchType === mixingExecution.currentBatchType &&
                step.sequenceNumber === mixingExecution.currentStageSequence + 1);
            if (nextStage) {
                await tx.mixingExecution.update({
                    where: {
                        executionBatchId: batch.id,
                    },
                    data: {
                        currentStageSequence: nextStage.sequenceNumber,
                    },
                });
                return {
                    success: true,
                    stageCompleted: true,
                    batchCompleted: false,
                    nextStageSequence: nextStage.sequenceNumber,
                };
            }
            return this.finishMixing(tx, batch);
        });
    }
    async finishMixing(tx, batch) {
        const currentBatchType = batch.mixingExecution.currentBatchType;
        if (currentBatchType === 'MASTER_BATCH' && !batch.masterBatch) {
            const qrId = `MB-${batch.execution.executionCode}-B${batch.batchNumber}`;
            const masterBatch = await tx.masterBatch.create({
                data: {
                    qrId,
                    executionBatchId: batch.id,
                    recipeId: batch.execution.recipe.id,
                },
            });
            return {
                success: true,
                stageCompleted: true,
                batchCompleted: false,
                masterBatchCreated: true,
                masterBatchId: masterBatch.id,
                qrId: masterBatch.qrId,
                recipeCode: batch.execution.recipe.recipeCode,
                batchNumber: batch.batchNumber,
            };
        }
        const completedAt = new Date();
        const shift = (0, shift_calculator_1.calculateShift)(completedAt);
        await tx.mixingExecution.update({
            where: {
                executionBatchId: batch.id,
            },
            data: {
                status: client_1.MixingExecutionStatus.COMPLETED,
                completedAt,
            },
        });
        await tx.executionBatch.update({
            where: {
                id: batch.id,
            },
            data: {
                mixingStatus: client_1.BatchProcessStatus.COMPLETED,
                status: client_1.BatchExecutionStatus.COMPLETED,
                completedAt,
            },
        });
        const qrId = `FB-${batch.execution.executionCode}-B${batch.batchNumber}`;
        // Determine expiry date for Final Batch
        let finalBatchExpiryDate = null;
        const execution = await tx.execution.findUnique({
            where: { id: batch.executionId },
            select: { finalBatchExpiringDate: true },
        });
        if (execution?.finalBatchExpiringDate) {
            finalBatchExpiryDate = new Date(execution.finalBatchExpiringDate);
        }
        const finalBatch = await tx.finalBatch.create({
            data: {
                qrId,
                executionBatchId: batch.id,
                recipeId: batch.execution.recipe.id,
                mixingCompletedAt: completedAt,
                shift,
                expiryDate: finalBatchExpiryDate,
            },
        });
        await this.updateExecutionStatus(tx, batch.executionId);
        return {
            success: true,
            stageCompleted: true,
            batchCompleted: true,
            finalBatchId: finalBatch.id,
            qrId: finalBatch.qrId,
            recipeCode: batch.execution.recipe.recipeCode,
            batchNumber: batch.batchNumber,
            shift,
            expiryDate: finalBatchExpiryDate,
        };
    }
    async recipeWritten(executionBatchId) {
        await this.prisma.mixingExecution.update({
            where: {
                executionBatchId,
            },
            data: {
                recipeWritten: true,
                status: client_1.MixingExecutionStatus.IN_PROGRESS,
                startedAt: new Date(),
            },
        });
        return {
            success: true,
        };
    }
    async setFinalBatchExpiryDate(finalBatchId, daysAfterCompletion, explicitExpiryDate) {
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: { id: finalBatchId },
            include: {
                executionBatch: {
                    include: {
                        execution: true,
                    },
                },
            },
        });
        if (!finalBatch) {
            throw new common_1.NotFoundException('Final Batch not found.');
        }
        if (finalBatch.expiryDate) {
            throw new common_1.BadRequestException('Expiry date is already set for this Final Batch.');
        }
        let expiryDate;
        if (explicitExpiryDate) {
            expiryDate = new Date(explicitExpiryDate);
        }
        else {
            const baseDate = finalBatch.mixingCompletedAt ?? finalBatch.createdAt;
            expiryDate = new Date(baseDate.getTime() + daysAfterCompletion * 24 * 60 * 60 * 1000);
        }
        const updated = await this.prisma.finalBatch.update({
            where: { id: finalBatchId },
            data: { expiryDate },
        });
        return {
            success: true,
            expiryDate: updated.expiryDate,
        };
    }
    async updateExecutionStatus(tx, executionId) {
        const batches = await tx.executionBatch.findMany({
            where: {
                executionId,
            },
            select: {
                status: true,
            },
        });
        if (batches.length === 0) {
            return;
        }
        const allCompleted = batches.every((batch) => batch.status === client_1.BatchExecutionStatus.COMPLETED);
        await tx.execution.update({
            where: {
                id: executionId,
            },
            data: {
                status: allCompleted
                    ? client_1.ExecutionStatus.COMPLETED
                    : client_1.ExecutionStatus.RUNNING,
            },
        });
    }
};
exports.MixingService = MixingService;
exports.MixingService = MixingService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], MixingService);
