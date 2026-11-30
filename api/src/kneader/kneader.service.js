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
exports.KneaderService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const kneader_response_type_1 = require("./types/kneader-response.type");
let KneaderService = class KneaderService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async scan(dto) {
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
                    recipeStep: {
                        include: {
                            ingredients: true,
                        },
                    },
                    executionBatch: {
                        include: {
                            kneaderExecution: true,
                            execution: {
                                include: {
                                    recipe: {
                                        include: {
                                            steps: {
                                                include: {
                                                    ingredients: {
                                                        include: {
                                                            ingredient: true,
                                                        },
                                                    },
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
            if (!executionIngredient) {
                throw new common_1.NotFoundException('Invalid QR Code.');
            }
            const batch = executionIngredient.executionBatch;
            const kneaderExecution = batch.kneaderExecution;
            if (!kneaderExecution) {
                throw new common_1.NotFoundException('Kneader execution not found.');
            }
            if (kneaderExecution.status === 'COMPLETED') {
                return {
                    result: kneader_response_type_1.KneaderResult.WRONG_BATCH,
                    writeRecipe: false,
                    scanNext: false,
                    readyToStart: false,
                    batchComplete: false,
                };
            }
            if (executionIngredient.actualQuantity === null) {
                return {
                    result: kneader_response_type_1.KneaderResult.WEIGH_NOT_DONE,
                };
            }
            if (executionIngredient.status === client_1.IngredientExecutionStatus.CONSUMED) {
                return {
                    result: kneader_response_type_1.KneaderResult.PROCESS_ALREADY_DONE,
                };
            }
            if (executionIngredient.kneaderScanned) {
                return {
                    result: kneader_response_type_1.KneaderResult.DUPLICATE_SCAN,
                    writeRecipe: false,
                    scanNext: false,
                    readyToStart: false,
                    batchComplete: false,
                };
            }
            const currentRecipeStep = this.getCurrentStep(batch);
            if (!currentRecipeStep) {
                return {
                    result: kneader_response_type_1.KneaderResult.PROCESS_ALREADY_DONE,
                    writeRecipe: false,
                    scanNext: false,
                    readyToStart: false,
                    batchComplete: true,
                };
            }
            if (executionIngredient.recipeStep.sequenceNumber !==
                currentRecipeStep.sequenceNumber) {
                return {
                    result: kneader_response_type_1.KneaderResult.WRONG_STAGE,
                    writeRecipe: false,
                    scanNext: false,
                    readyToStart: false,
                    batchComplete: false,
                };
            }
            await tx.executionBatch.update({
                where: {
                    id: batch.id,
                },
                data: {
                    status: client_1.BatchExecutionStatus.RUNNING,
                    kneaderStatus: client_1.BatchProcessStatus.RUNNING,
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
                    kneaderScanned: true,
                },
            });
            const currentStepIngredients = this.getCurrentStepIngredients(batch.ingredients, currentRecipeStep.id);
            const scannedCount = await tx.executionIngredient.count({
                where: {
                    executionBatchId: batch.id,
                    recipeStepId: currentRecipeStep.id,
                    kneaderScanned: true,
                },
            });
            const totalIngredients = currentStepIngredients.length;
            const allScanned = scannedCount === totalIngredients;
            return {
                result: kneader_response_type_1.KneaderResult.VALID,
                executionBatchId: batch.id,
                writeRecipe: !kneaderExecution.recipeWritten,
                recipeCode: batch.execution.recipe.recipeCode,
                stageTimings: this.buildStageTimings(batch.execution.recipe.steps, kneaderExecution.currentBatchType),
                totalStages: batch.execution.recipe.steps.filter((step) => step.stepType === client_1.StepType.KNEADER &&
                    step.batchType === kneaderExecution.currentBatchType).length,
                readyToStart: allScanned,
                scanNext: !allScanned,
                batchComplete: false,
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
                    kneaderExecution: true,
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
            if (!batch.kneaderExecution) {
                throw new common_1.NotFoundException('Kneader execution not found.');
            }
            const kneaderExecution = batch.kneaderExecution;
            const currentStep = batch.execution.recipe.steps.find((step) => step.stepType === client_1.StepType.KNEADER &&
                step.batchType === kneaderExecution.currentBatchType &&
                step.sequenceNumber === kneaderExecution.currentStepSequence);
            if (!currentStep) {
                throw new common_1.NotFoundException('Current kneader step not found.');
            }
            const pendingScans = await tx.executionIngredient.count({
                where: {
                    executionBatchId: batch.id,
                    recipeStepId: currentStep.id,
                    kneaderScanned: false,
                    status: client_1.IngredientExecutionStatus.WEIGHED,
                },
            });
            if (pendingScans > 0) {
                throw new common_1.BadRequestException('All ingredients of the current stage have not been scanned.');
            }
            await tx.executionIngredient.updateMany({
                where: {
                    executionBatchId: batch.id,
                    recipeStepId: currentStep.id,
                },
                data: {
                    status: client_1.IngredientExecutionStatus.CONSUMED,
                    kneaderScanned: false,
                },
            });
            const nextStep = batch.execution.recipe.steps.find((step) => step.stepType === client_1.StepType.KNEADER &&
                step.batchType === kneaderExecution.currentBatchType &&
                step.sequenceNumber === kneaderExecution.currentStepSequence + 1);
            if (nextStep) {
                await tx.kneaderExecution.update({
                    where: {
                        executionBatchId: batch.id,
                    },
                    data: {
                        currentStepSequence: nextStep.sequenceNumber,
                    },
                });
                return {
                    success: true,
                    stageCompleted: true,
                    batchCompleted: false,
                    nextStepSequence: nextStep.sequenceNumber,
                };
            }
            const hasFinalBatchSteps = batch.execution.recipe.steps.some((step) => step.stepType === client_1.StepType.KNEADER && step.batchType === 'FINAL_BATCH');
            if (kneaderExecution.currentBatchType === 'MASTER_BATCH' &&
                hasFinalBatchSteps) {
                await tx.kneaderExecution.update({
                    where: {
                        executionBatchId: batch.id,
                    },
                    data: {
                        currentBatchType: 'FINAL_BATCH',
                        currentStepSequence: 1,
                    },
                });
                return {
                    success: true,
                    stageCompleted: true,
                    batchCompleted: false,
                    nextBatchType: 'FINAL_BATCH',
                    nextStepSequence: 1,
                };
            }
            return this.finishKneader(tx, batch);
        });
    }
    async recipeWritten(dto) {
        await this.prisma.kneaderExecution.update({
            where: {
                executionBatchId: dto.executionBatchId,
            },
            data: {
                recipeWritten: true,
            },
        });
        return {
            success: true,
        };
    }
    async finishKneader(tx, batch) {
        await tx.kneaderExecution.update({
            where: {
                executionBatchId: batch.id,
            },
            data: {
                status: client_1.KneaderExecutionStatus.COMPLETED,
            },
        });
        await tx.executionBatch.update({
            where: {
                id: batch.id,
            },
            data: {
                kneaderStatus: client_1.BatchProcessStatus.COMPLETED,
            },
        });
        const currentBatchType = batch.kneaderExecution.currentBatchType;
        if (currentBatchType === 'MASTER_BATCH') {
            const qrId = `MB-${batch.execution.executionCode}-B${batch.batchNumber}`;
            const masterBatch = await tx.masterBatch.create({
                data: {
                    qrId,
                    executionBatchId: batch.id,
                    recipeId: batch.execution.recipe.id,
                },
            });
            const hasMixingSteps = batch.execution.recipe.steps.some((step) => step.stepType === client_1.StepType.MIXING);
            if (hasMixingSteps) {
                await tx.mixingExecution.create({
                    data: {
                        executionBatchId: batch.id,
                        currentBatchType: 'FINAL_BATCH',
                    },
                });
            }
            await tx.executionBatch.update({
                where: {
                    id: batch.id,
                },
                data: {
                    status: client_1.BatchExecutionStatus.RUNNING,
                },
            });
            return {
                success: true,
                stageCompleted: true,
                batchCompleted: false,
                masterBatchId: masterBatch.id,
                qrId: masterBatch.qrId,
                recipeCode: batch.execution.recipe.recipeCode,
                batchNumber: batch.batchNumber,
            };
        }
        const qrId = `FB-${batch.execution.executionCode}-B${batch.batchNumber}`;
        const finalBatch = await tx.finalBatch.create({
            data: {
                qrId,
                executionBatchId: batch.id,
                recipeId: batch.execution.recipe.id,
            },
        });
        await tx.executionBatch.update({
            where: {
                id: batch.id,
            },
            data: {
                status: client_1.BatchExecutionStatus.COMPLETED,
                completedAt: new Date(),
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
        };
    }
    getCurrentStep(batch) {
        return batch.execution.recipe.steps.find((step) => step.stepType === client_1.StepType.KNEADER &&
            step.batchType === batch.kneaderExecution.currentBatchType &&
            step.sequenceNumber === batch.kneaderExecution.currentStepSequence);
    }
    getCurrentStepIngredients(batchIngredients, recipeStepId) {
        return batchIngredients.filter((ingredient) => ingredient.recipeStepId === recipeStepId);
    }
    buildStageTimings(steps, batchType) {
        const timings = [];
        const kneaderSteps = steps
            .filter((step) => step.stepType === client_1.StepType.KNEADER && step.batchType === batchType)
            .sort((a, b) => a.sequenceNumber - b.sequenceNumber);
        for (const step of kneaderSteps) {
            timings.push(step.timerSeconds);
        }
        while (timings.length < 5) {
            timings.push(0);
        }
        return timings;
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
exports.KneaderService = KneaderService;
exports.KneaderService = KneaderService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], KneaderService);
