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
exports.QcService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const system_config_service_1 = require("../system-config/system-config.service");
const client_1 = require("@prisma/client");
let QcService = class QcService {
    constructor(prisma, systemConfigService) {
        this.prisma = prisma;
        this.systemConfigService = systemConfigService;
    }
    computeMinMax(targetValue, tolerance, toleranceType) {
        if (targetValue === undefined || targetValue === null) {
            return { minValue: null, maxValue: null };
        }
        if (tolerance === undefined || tolerance === null) {
            return { minValue: targetValue, maxValue: targetValue };
        }
        if (toleranceType === 'PERCENTAGE') {
            return {
                minValue: targetValue * (1 - tolerance / 100),
                maxValue: targetValue * (1 + tolerance / 100),
            };
        }
        return {
            minValue: targetValue - tolerance,
            maxValue: targetValue + tolerance,
        };
    }
    async getRetestLimitValue() {
        const setting = await this.prisma.systemSetting.findUnique({
            where: { key: 'QC_RETEST_LIMIT' },
        });
        const parsed = setting?.value ? parseInt(setting.value, 10) : 1;
        return Number.isNaN(parsed) || parsed < 0 ? 1 : parsed;
    }
    async createSpecification(dto) {
        // Check recipe exists
        const recipe = await this.prisma.recipe.findUnique({
            where: {
                id: dto.recipeId,
            },
        });
        if (!recipe) {
            throw new common_1.BadRequestException('Recipe not found.');
        }
        // Prevent duplicate specification
        const existing = await this.prisma.qcSpecification.findUnique({
            where: {
                recipeId: dto.recipeId,
            },
        });
        if (existing) {
            throw new common_1.BadRequestException('QC Specification already exists for this recipe.');
        }
        // Calculate minValue/maxValue for each parameter
        const computeMinMax = (targetValue, tolerance, toleranceType) => {
            if (targetValue === undefined || targetValue === null || tolerance === undefined || tolerance === null) {
                return { minValue: undefined, maxValue: undefined };
            }
            if (toleranceType === 'PERCENTAGE') {
                return {
                    minValue: targetValue * (1 - tolerance / 100),
                    maxValue: targetValue * (1 + tolerance / 100),
                };
            }
            return {
                minValue: targetValue - tolerance,
                maxValue: targetValue + tolerance,
            };
        };
        // Build parameters array from dto.parameters or auto-seed from legacy fields
        let specParameters = [];
        if (dto.parameters && dto.parameters.length > 0) {
            specParameters = dto.parameters.map((p, index) => {
                const { minValue, maxValue } = computeMinMax(p.targetValue, p.tolerance, p.toleranceType);
                return {
                    name: p.name,
                    testMethod: p.testMethod,
                    unit: p.unit,
                    targetValue: p.targetValue,
                    tolerance: p.tolerance,
                    toleranceType: p.toleranceType,
                    minValue,
                    maxValue,
                    displayOrder: p.displayOrder ?? index + 1,
                    isEnabled: p.isEnabled ?? true,
                    isDependentOnElongation: p.isDependentOnElongation ?? false,
                };
            });
        }
        else {
            // Auto-seed default parameters from legacy specification fields
            const defaultParams = [
                { name: 'Hardness', unit: 'Shore A', targetValue: dto.hardness ?? 60, displayOrder: 1, isDependentOnElongation: false },
                { name: 'Specific Gravity', unit: 'g/cm³', targetValue: dto.specificGravity ?? 1.2, displayOrder: 2, isDependentOnElongation: false },
                { name: 'Tensile Strength', unit: 'MPa', targetValue: dto.tensile ?? 15, displayOrder: 3, isDependentOnElongation: false },
                { name: 'Elongation at Break', unit: '%', targetValue: dto.elongation ?? 300, displayOrder: 4, isDependentOnElongation: false },
                { name: 'Rheometer', unit: 'dN·m', testMethod: 'ASTM D5289', targetValue: undefined, tolerance: undefined, toleranceType: undefined, displayOrder: 5, isDependentOnElongation: false },
                { name: 'Rheometer ML', unit: 'dN·m', testMethod: 'ASTM D5289', targetValue: 2.7, tolerance: 0.75, toleranceType: 'ABSOLUTE', displayOrder: 6, isDependentOnElongation: true },
                { name: 'Rheometer MH', unit: 'dN·m', testMethod: 'ASTM D5289', targetValue: 17.5, tolerance: 2.5, toleranceType: 'ABSOLUTE', displayOrder: 7, isDependentOnElongation: true },
                { name: 'Scorch Time TS2', unit: 'min', testMethod: 'ASTM D5289', targetValue: 1.5, tolerance: 0.3, toleranceType: 'ABSOLUTE', displayOrder: 8, isDependentOnElongation: true },
                { name: 'Cure Time TC90', unit: 'min', testMethod: 'ASTM D5289', targetValue: 5.0, tolerance: 1.0, toleranceType: 'ABSOLUTE', displayOrder: 9, isDependentOnElongation: true },
                { name: 'Compression Set', unit: '%', targetValue: dto.compressionSet ?? 25, displayOrder: 10, isDependentOnElongation: false },
            ];
            specParameters = defaultParams.map((p, index) => {
                const { minValue, maxValue } = computeMinMax(p.targetValue, p.tolerance, p.toleranceType);
                return {
                    ...p,
                    minValue,
                    maxValue,
                };
            });
        }
        const specification = await this.prisma.qcSpecification.create({
            data: {
                recipeId: dto.recipeId,
                hardness: dto.hardness ?? null,
                tensile: dto.tensile ?? null,
                elongation: dto.elongation ?? null,
                specificGravity: dto.specificGravity ?? null,
                compressionSet: dto.compressionSet ?? null,
                parameters: {
                    create: specParameters,
                },
            },
            include: {
                recipe: true,
                parameters: {
                    orderBy: { displayOrder: 'asc' },
                },
            },
        });
        return {
            message: 'QC Specification created successfully.',
            specification,
        };
    }
    async findAllSpecifications() {
        return this.prisma.qcSpecification.findMany({
            include: {
                recipe: true,
            },
            orderBy: {
                recipeId: 'asc',
            },
        });
    }
    async findSpecification(id) {
        const specification = await this.prisma.qcSpecification.findUnique({
            where: {
                id,
            },
            include: {
                recipe: true,
            },
        });
        if (!specification) {
            throw new common_1.BadRequestException('QC Specification not found.');
        }
        return specification;
    }
    async updateSpecification(id, dto) {
        const existing = await this.prisma.qcSpecification.findUnique({
            where: {
                id,
            },
        });
        if (!existing) {
            throw new common_1.BadRequestException('QC Specification not found.');
        }
        // If recipe is changed, ensure uniqueness
        if (dto.recipeId && dto.recipeId !== existing.recipeId) {
            const recipeExists = await this.prisma.recipe.findUnique({
                where: {
                    id: dto.recipeId,
                },
            });
            if (!recipeExists) {
                throw new common_1.BadRequestException('Recipe not found.');
            }
            const duplicate = await this.prisma.qcSpecification.findUnique({
                where: {
                    recipeId: dto.recipeId,
                },
            });
            if (duplicate) {
                throw new common_1.BadRequestException('QC Specification already exists for this recipe.');
            }
        }
        const specification = await this.prisma.qcSpecification.update({
            where: {
                id,
            },
            data: dto,
            include: {
                recipe: true,
            },
        });
        return {
            message: 'QC Specification updated successfully.',
            specification,
        };
    }
    async deleteSpecification(id) {
        const existing = await this.prisma.qcSpecification.findUnique({
            where: {
                id,
            },
        });
        if (!existing) {
            throw new common_1.BadRequestException('QC Specification not found.');
        }
        await this.prisma.qcSpecification.delete({
            where: {
                id,
            },
        });
        return {
            message: 'QC Specification deleted successfully.',
        };
    }
    async scanQr(dto) {
        const qrId = dto.qrId;
        // Check QR code type and provide helpful error
        if (qrId.startsWith('EI-')) {
            throw new common_1.BadRequestException('Invalid QR code for QC scan. ExecutionIngredient QR codes (EI-...) are for ingredient tracking during weighing/mixing. Please scan the FinalBatch QR code (FB-...) for QC inspection.');
        }
        if (qrId.startsWith('MB-')) {
            throw new common_1.BadRequestException('Invalid QR code for QC scan. MasterBatch QR codes (MB-...) are for mixing process. Please scan the FinalBatch QR code (FB-...) for QC inspection.');
        }
        if (qrId.startsWith('BW-')) {
            throw new common_1.BadRequestException('Invalid QR code for QC scan. Weighing QR codes (BW-...) are for inward material. Please scan the FinalBatch QR code (FB-...) for QC inspection.');
        }
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: {
                qrId,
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
        if (!finalBatch) {
            throw new common_1.BadRequestException('Final Batch not found. Please ensure you are scanning a valid FinalBatch QR code (format: FB-{EXECUTION_CODE}-B{batchNum}).');
        }
        let specification = await this.prisma.qcSpecification.findUnique({
            where: {
                recipeId: finalBatch.recipeId,
            },
            include: {
                parameters: {
                    orderBy: { displayOrder: 'asc' },
                },
            },
        });
        if (!specification) {
            throw new common_1.BadRequestException('QC Specification not found for this recipe.');
        }
        // If parameters array is empty, auto-seed default parameters from specification values
        if (specification.parameters.length === 0) {
            const defaultParams = [
                { name: 'Hardness', unit: 'Shore A', targetValue: specification.hardness ?? 60, displayOrder: 1, isDependentOnElongation: false },
                { name: 'Specific Gravity', unit: 'g/cm³', targetValue: specification.specificGravity ?? 1.2, displayOrder: 2, isDependentOnElongation: false },
                { name: 'Tensile Strength', unit: 'MPa', targetValue: specification.tensile ?? 15, displayOrder: 3, isDependentOnElongation: false },
                { name: 'Elongation at Break', unit: '%', targetValue: specification.elongation ?? 300, displayOrder: 4, isDependentOnElongation: false },
                { name: 'Rheometer', unit: 'dN·m', testMethod: 'ASTM D5289', targetValue: undefined, tolerance: undefined, toleranceType: undefined, displayOrder: 5, isDependentOnElongation: false },
                { name: 'Rheometer ML', unit: 'dN·m', testMethod: 'ASTM D5289', targetValue: 2.7, tolerance: 0.75, toleranceType: 'ABSOLUTE', displayOrder: 6, isDependentOnElongation: true },
                { name: 'Rheometer MH', unit: 'dN·m', testMethod: 'ASTM D5289', targetValue: 17.5, tolerance: 2.5, toleranceType: 'ABSOLUTE', displayOrder: 7, isDependentOnElongation: true },
                { name: 'Scorch Time TS2', unit: 'min', testMethod: 'ASTM D5289', targetValue: 1.5, tolerance: 0.3, toleranceType: 'ABSOLUTE', displayOrder: 8, isDependentOnElongation: true },
                { name: 'Cure Time TC90', unit: 'min', testMethod: 'ASTM D5289', targetValue: 5.0, tolerance: 1.0, toleranceType: 'ABSOLUTE', displayOrder: 9, isDependentOnElongation: true },
                { name: 'Compression Set', unit: '%', targetValue: specification.compressionSet ?? 25, displayOrder: 10, isDependentOnElongation: false },
            ];
            for (const p of defaultParams) {
                await this.prisma.qcSpecificationParameter.create({
                    data: {
                        specificationId: specification.id,
                        name: p.name,
                        unit: p.unit,
                        testMethod: p.testMethod,
                        targetValue: p.targetValue,
                        tolerance: p.tolerance,
                        toleranceType: p.toleranceType,
                        displayOrder: p.displayOrder,
                        isEnabled: true,
                        isDependentOnElongation: p.isDependentOnElongation,
                    },
                });
            }
            specification = await this.prisma.qcSpecification.findUnique({
                where: { id: specification.id },
                include: {
                    parameters: { orderBy: { displayOrder: 'asc' } },
                },
            });
        }
        // Create or retrieve batch specification snapshot for this final batch
        const computeMinMax = (targetValue, tolerance, toleranceType) => {
            if (targetValue === undefined || targetValue === null || tolerance === undefined || tolerance === null) {
                return { minValue: undefined, maxValue: undefined };
            }
            if (toleranceType === 'PERCENTAGE') {
                return {
                    minValue: targetValue * (1 - tolerance / 100),
                    maxValue: targetValue * (1 + tolerance / 100),
                };
            }
            return {
                minValue: targetValue - tolerance,
                maxValue: targetValue + tolerance,
            };
        };
        let batchSpecification = await this.prisma.qcBatchSpecification.findUnique({
            where: {
                finalBatchId: finalBatch.id,
            },
            include: {
                parameters: {
                    orderBy: { displayOrder: 'asc' },
                    include: {
                        specificationParameter: true,
                    },
                },
            },
        });
        if (!batchSpecification) {
            batchSpecification = await this.prisma.qcBatchSpecification.create({
                data: {
                    finalBatchId: finalBatch.id,
                    specificationId: specification.id,
                    parameters: {
                        create: specification.parameters.map((p, index) => {
                            const { minValue, maxValue } = computeMinMax(p.targetValue, p.tolerance, p.toleranceType);
                            return {
                                specificationParameterId: p.id,
                                name: p.name,
                                testMethod: p.testMethod,
                                unit: p.unit,
                                targetValue: p.targetValue,
                                tolerance: p.tolerance,
                                toleranceType: p.toleranceType,
                                minValue,
                                maxValue,
                                displayOrder: p.displayOrder,
                                isEnabled: p.isEnabled,
                            };
                        }),
                    },
                },
                include: {
                    parameters: {
                        orderBy: { displayOrder: 'asc' },
                        include: {
                            specificationParameter: true,
                        },
                    },
                },
            });
        }
        // Completed attempts only (drafts are not inspection attempts)
        const [existingAttempts, draftInspection, previousAudits, retestLimit] = await Promise.all([
            this.prisma.qcInspection.count({
                where: { finalBatchId: finalBatch.id, isDraft: false },
            }),
            this.prisma.qcInspection.findFirst({
                where: { finalBatchId: finalBatch.id, isDraft: true },
                include: { parameters: true },
                orderBy: { updatedAt: 'desc' },
            }),
            this.prisma.qcRetestAudit.findMany({
                where: { qcInspection: { finalBatchId: finalBatch.id } },
                orderBy: { dateTime: 'asc' },
            }),
            this.getRetestLimitValue(),
        ]);
        return {
            finalBatchId: finalBatch.id,
            qrId: finalBatch.qrId,
            recipe: finalBatch.recipe,
            batch: finalBatch.executionBatch,
            specification,
            batchSpecification: {
                id: batchSpecification.id,
                parameters: batchSpecification.parameters.map((p) => ({
                    id: p.id,
                    specificationParameterId: p.specificationParameterId,
                    name: p.name,
                    testMethod: p.testMethod,
                    unit: p.unit,
                    targetValue: p.targetValue,
                    tolerance: p.tolerance,
                    toleranceType: p.toleranceType,
                    minValue: p.minValue,
                    maxValue: p.maxValue,
                    displayOrder: p.displayOrder,
                    isEnabled: p.isEnabled,
                    isDependentOnElongation: p.specificationParameter?.isDependentOnElongation ?? false,
                })),
            },
            draftInspection: draftInspection
                ? {
                    id: draftInspection.id,
                    parameters: draftInspection.parameters.map((p) => ({
                        batchSpecificationParameterId: p.batchSpecificationParameterId,
                        testMethod: p.testMethod,
                        unit: p.unit,
                        specificationText: p.specificationText,
                        isEnabled: p.isEnabled,
                    })),
                }
                : null,
            previousAudits,
            retestLimit,
            attemptCount: existingAttempts,
        };
    }
    async saveSpecificationDraft(dto, userId) {
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: { id: dto.finalBatchId },
        });
        if (!finalBatch) {
            throw new common_1.BadRequestException('Final Batch not found.');
        }
        const batchSpecification = await this.prisma.qcBatchSpecification.findUnique({
            where: { finalBatchId: dto.finalBatchId },
            include: { parameters: true },
        });
        if (!batchSpecification) {
            throw new common_1.BadRequestException('Batch specification not found. Scan the Final Batch QR code first.');
        }
        const completedAttempts = await this.prisma.qcInspection.count({
            where: { finalBatchId: dto.finalBatchId, isDraft: false },
        });
        if (completedAttempts > 0) {
            throw new common_1.BadRequestException('This batch already has a completed inspection. Use retest mode to add another attempt.');
        }
        const paramMap = new Map(batchSpecification.parameters.map((p) => [p.id, p]));
        for (const p of dto.parameters) {
            if (!paramMap.has(p.batchSpecificationParameterId)) {
                throw new common_1.BadRequestException('Invalid batch specification parameter for this inspection.');
            }
        }
        const draftParameterRows = dto.parameters.map((p) => {
            const existing = paramMap.get(p.batchSpecificationParameterId);
            const targetValue = p.targetValue !== undefined ? p.targetValue : existing.targetValue;
            const tolerance = p.tolerance !== undefined ? p.tolerance : existing.tolerance;
            const toleranceType = p.toleranceType !== undefined ? p.toleranceType : existing.toleranceType;
            const { minValue, maxValue } = this.computeMinMax(targetValue, tolerance, toleranceType);
            return {
                batchSpecificationParameterId: p.batchSpecificationParameterId,
                targetValue,
                tolerance,
                toleranceType,
                minValue,
                maxValue,
                testMethod: p.testMethod ?? existing.testMethod,
                unit: p.unit ?? existing.unit,
                specificationText: p.specificationText ?? null,
                isEnabled: p.isEnabled ?? false,
            };
        });
        const existingDraft = await this.prisma.qcInspection.findFirst({
            where: { finalBatchId: dto.finalBatchId, isDraft: true },
        });
        const inspection = await this.prisma.$transaction(async (tx) => {
            for (const row of draftParameterRows) {
                await tx.qcBatchSpecificationParameter.update({
                    where: { id: row.batchSpecificationParameterId },
                    data: {
                        targetValue: row.targetValue,
                        tolerance: row.tolerance,
                        toleranceType: row.toleranceType,
                        minValue: row.minValue,
                        maxValue: row.maxValue,
                        testMethod: row.testMethod,
                        unit: row.unit,
                        isEnabled: row.isEnabled,
                    },
                });
            }
            const parameterCreateData = draftParameterRows.map((row) => ({
                batchSpecificationParameterId: row.batchSpecificationParameterId,
                targetValue: row.targetValue,
                testMethod: row.testMethod,
                unit: row.unit,
                specificationText: row.specificationText,
                isEnabled: row.isEnabled,
                actualValue: null,
                result: null,
            }));
            if (existingDraft) {
                await tx.qcInspectionParameter.deleteMany({
                    where: { inspectionId: existingDraft.id },
                });
                return tx.qcInspection.update({
                    where: { id: existingDraft.id },
                    data: {
                        remarks: '[SPEC_SAVED]',
                        parameters: { create: parameterCreateData },
                    },
                    include: { parameters: true },
                });
            }
            return tx.qcInspection.create({
                data: {
                    finalBatchId: dto.finalBatchId,
                    qcSpecificationId: batchSpecification.specificationId,
                    batchSpecificationId: batchSpecification.id,
                    attemptNumber: 1,
                    inspectedById: userId,
                    overallResult: null,
                    status: client_1.QcStatus.PASS,
                    isDraft: true,
                    remarks: '[SPEC_SAVED]',
                    parameters: { create: parameterCreateData },
                },
                include: { parameters: true },
            });
        });
        return {
            message: 'QC Specification saved. Complete the inspection to enter test results.',
            inspection,
        };
    }
    async findRetestLimit() {
        return { limit: await this.getRetestLimitValue() };
    }
    async scanQrForBatchDisposition(qrId) {
        // Check QR code type and provide helpful error
        if (qrId.startsWith('EI-')) {
            throw new common_1.BadRequestException('Invalid QR code for Batch Disposition. ExecutionIngredient QR codes (EI-...) are for ingredient tracking during weighing/mixing. Please scan the FinalBatch QR code (FB-...) for Batch Disposition.');
        }
        if (qrId.startsWith('MB-')) {
            throw new common_1.BadRequestException('Invalid QR code for Batch Disposition. MasterBatch QR codes (MB-...) are for mixing process. Please scan the FinalBatch QR code (FB-...) for Batch Disposition.');
        }
        if (qrId.startsWith('BW-')) {
            throw new common_1.BadRequestException('Invalid QR code for Batch Disposition. Weighing QR codes (BW-...) are for inward material. Please scan the FinalBatch QR code (FB-...) for Batch Disposition.');
        }
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: {
                qrId,
            },
            include: {
                recipe: true,
                executionBatch: {
                    include: {
                        execution: true,
                        ingredients: {
                            select: { actualQuantity: true },
                        },
                    },
                },
                qcInspections: {
                    where: { isDraft: false },
                    orderBy: [{ attemptNumber: 'desc' }, { testedAt: 'desc' }],
                    include: {
                        parameters: {
                            include: {
                                batchSpecificationParameter: true,
                            },
                        },
                        inspectedBy: {
                            select: { id: true, name: true },
                        },
                    },
                },
            },
        });
        if (!finalBatch) {
            throw new common_1.BadRequestException('Final Batch not found. Please ensure you are scanning a valid FinalBatch QR code (format: FB-{EXECUTION_CODE}-B{batchNum}).');
        }
        // Check if QC Inspection exists and is completed
        const latestInspection = finalBatch.qcInspections[0];
        if (!latestInspection) {
            throw new common_1.BadRequestException('No QC Inspection found for this batch. Cannot proceed with Batch Disposition.');
        }
        // A failed batch with retest attempts remaining must be retested first
        const completedAttempts = finalBatch.qcInspections;
        const retestsUsed = Math.max(completedAttempts.length - 1, 0);
        const retestLimit = await this.getRetestLimitValue();
        const latestResult = latestInspection.overallResult ?? latestInspection.status;
        const isFailed = latestResult === 'FAIL' || latestResult === 'RETEST';
        const canRetest = isFailed && retestsUsed < retestLimit;
        if (canRetest) {
            throw new common_1.BadRequestException('Retest is available for this batch. Please complete the retest before proceeding with Batch Disposition.');
        }
        // Get the latest inspection for Batch Disposition
        const latestQcInspection = latestInspection;
        // Get label info if available
        const labelInfo = await this.prisma.qcLabelInfo.findFirst({
            where: { finalBatchId: finalBatch.id },
            orderBy: { createdAt: 'desc' },
        });
        // Calculate check statuses
        const allIngredientsWeighed = finalBatch.executionBatch?.ingredients?.every((ing) => ing.actualQuantity !== null && ing.actualQuantity !== undefined) ?? false;
        // QC Specification status is based on QC Inspection overall result
        const qcSpecificationStatus = latestQcInspection.overallResult === 'PASS' ? 'PASS' : 'FAIL';
        // Traceability Complete - check if label info exists and all traceability fields are filled
        const traceabilityComplete = labelInfo
            ? ['customerName', 'partName', 'partNumber', 'expiryDate', 'compoundName'].every((field) => {
                const value = labelInfo[field];
                return value && String(value).trim() !== '';
            })
            : false;
        // Batch Release - approved if all checks pass
        const batchRelease = allIngredientsWeighed && qcSpecificationStatus === 'PASS' && traceabilityComplete ? 'APPROVED' : 'NOT APPROVED';
        // Get released by info
        const releasedBy = labelInfo?.createdAt ? {
            name: labelInfo.createdAt, // This is a date, we need to get the user who created it
            date: labelInfo.createdAt,
        } : null;
        return {
            finalBatch: {
                id: finalBatch.id,
                qrId: finalBatch.qrId,
                batchNumber: finalBatch.qrId?.split('-').pop() ?? '',
                recipe: {
                    id: finalBatch.recipe?.id,
                    recipeCode: finalBatch.recipe?.recipeCode,
                    name: finalBatch.recipe?.name,
                },
                executionBatch: finalBatch.executionBatch ? {
                    batchNumber: finalBatch.executionBatch.batchNumber,
                    executionCode: finalBatch.executionBatch.execution?.executionCode,
                } : null,
            },
            qcInspection: {
                id: latestQcInspection.id,
                status: latestQcInspection.status,
                overallResult: latestQcInspection.overallResult,
                testedAt: latestQcInspection.testedAt,
                inspectedBy: latestQcInspection.inspectedBy,
            },
            checks: {
                allIngredientsWeighed: allIngredientsWeighed ? 'PASS' : 'FAIL',
                weighingWithinTolerance: 'PASS', // Default PASS as per requirements
                mixingParameters: 'PASS', // Default PASS as per requirements
                qcSpecification: qcSpecificationStatus,
                traceabilityComplete: traceabilityComplete ? 'PASS' : 'FAIL',
                batchRelease: batchRelease,
            },
            labelInfo: labelInfo ? {
                customerName: labelInfo.customerName,
                partName: labelInfo.partName,
                partNumber: labelInfo.partNumber,
                expiryDate: labelInfo.expiryDate,
                compoundName: labelInfo.compoundName,
                qcStatus: qcSpecificationStatus, // Show actual QC Specification result
                mixingDate: labelInfo.mixingDate,
                shift: labelInfo.shift,
            } : null,
            releasedBy: labelInfo ? {
                name: 'QC User', // We'll need to get the actual user name
                date: labelInfo.createdAt,
            } : null,
        };
    }
    async createInspection(dto, userId) {
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: {
                id: dto.finalBatchId,
            },
            include: { recipe: true },
        });
        if (!finalBatch) {
            throw new common_1.BadRequestException('Final Batch not found.');
        }
        // Get or create batch specification snapshot
        let batchSpecification = await this.prisma.qcBatchSpecification.findUnique({
            where: {
                finalBatchId: dto.finalBatchId,
            },
            include: {
                parameters: {
                    orderBy: { displayOrder: 'asc' },
                    include: {
                        specificationParameter: true,
                    },
                },
            },
        });
        if (!batchSpecification) {
            const specification = await this.prisma.qcSpecification.findUnique({
                where: { recipeId: finalBatch.recipeId },
                include: { parameters: { orderBy: { displayOrder: 'asc' } } },
            });
            if (!specification) {
                throw new common_1.BadRequestException('QC Specification not found for this recipe.');
            }
            const computeMinMax = (targetValue, tolerance, toleranceType) => {
                if (targetValue === undefined || targetValue === null || tolerance === undefined || tolerance === null) {
                    return { minValue: undefined, maxValue: undefined };
                }
                if (toleranceType === 'PERCENTAGE') {
                    return {
                        minValue: targetValue * (1 - tolerance / 100),
                        maxValue: targetValue * (1 + tolerance / 100),
                    };
                }
                return {
                    minValue: targetValue - tolerance,
                    maxValue: targetValue + tolerance,
                };
            };
            batchSpecification = await this.prisma.qcBatchSpecification.create({
                data: {
                    finalBatchId: dto.finalBatchId,
                    specificationId: specification.id,
                    parameters: {
                        create: specification.parameters.map((p) => {
                            const { minValue, maxValue } = computeMinMax(p.targetValue, p.tolerance, p.toleranceType);
                            return {
                                specificationParameterId: p.id,
                                name: p.name,
                                testMethod: p.testMethod,
                                unit: p.unit,
                                targetValue: p.targetValue,
                                tolerance: p.tolerance,
                                toleranceType: p.toleranceType,
                                minValue,
                                maxValue,
                                displayOrder: p.displayOrder,
                                isEnabled: p.isEnabled,
                            };
                        }),
                    },
                },
                include: {
                    parameters: {
                        orderBy: { displayOrder: 'asc' },
                        include: {
                            specificationParameter: true,
                        },
                    },
                },
            });
        }
        const batchSpecParamMap = new Map(batchSpecification.parameters.map((p) => [p.id, p]));
        const retestLimit = await this.getRetestLimitValue();
        // Completed attempts only - drafts are not counted as attempts
        const existingAttempts = await this.prisma.qcInspection.count({
            where: { finalBatchId: dto.finalBatchId, isDraft: false },
        });
        // Determine if this is a retest
        let parentInspection = null;
        let attemptNumber = 1;
        if (dto.inspectionId) {
            parentInspection = await this.prisma.qcInspection.findUnique({
                where: { id: dto.inspectionId },
            });
            if (!parentInspection) {
                throw new common_1.BadRequestException('Original inspection for retest not found.');
            }
            if (parentInspection.finalBatchId !== dto.finalBatchId) {
                throw new common_1.BadRequestException('Inspection ID does not match the provided final batch ID.');
            }
            if (parentInspection.isDraft) {
                throw new common_1.BadRequestException('The selected inspection is still a draft. Complete it before retesting.');
            }
            const parentResult = parentInspection.overallResult ?? parentInspection.status;
            if (parentResult === client_1.QcStatus.PASS) {
                throw new common_1.BadRequestException('This batch already passed QC. Retest is not allowed.');
            }
            // Retests already used = completed attempts minus the initial inspection
            const retestsUsed = Math.max(existingAttempts - 1, 0);
            if (retestsUsed >= retestLimit) {
                throw new common_1.BadRequestException(`Maximum retest limit (${retestLimit}) reached for this batch. No further retests allowed.`);
            }
            // Corrective action is mandatory for retests
            if (!dto.correctiveAction) {
                throw new common_1.BadRequestException('Corrective action details are required for retest attempts.');
            }
            attemptNumber = parentInspection.attemptNumber + 1;
        }
        else {
            // Initial inspection - check if attempts already exist
            if (existingAttempts > 0) {
                throw new common_1.BadRequestException('An inspection already exists for this batch. Use retest mode instead.');
            }
        }
        // Validate that every enabled, measurable parameter has a numeric actual value
        for (const param of dto.parameters) {
            const batchSpecParam = batchSpecParamMap.get(param.batchSpecificationParameterId);
            if (!batchSpecParam) {
                throw new common_1.BadRequestException('Invalid batch specification parameter for this inspection.');
            }
            const isRheometerParent = batchSpecParam.name.trim().toLowerCase() === 'rheometer';
            if (param.isEnabled === false || isRheometerParent)
                continue;
            const raw = param.actualValue;
            if (raw === undefined || raw === null || String(raw).trim() === '') {
                throw new common_1.BadRequestException(`Actual value is required for "${batchSpecParam.name}".`);
            }
            if (Number.isNaN(parseFloat(String(raw)))) {
                throw new common_1.BadRequestException(`Actual value for "${batchSpecParam.name}" must be numeric.`);
            }
        }
        // Build parameter map from batch specification
        const buildParameterRows = (params) => {
            return params.map((param) => {
                const batchSpecParam = batchSpecParamMap.get(param.batchSpecificationParameterId);
                if (!batchSpecParam) {
                    throw new common_1.BadRequestException('Invalid batch specification parameter for this inspection.');
                }
                // Auto-calculate PASS/FAIL based on actual value vs target ± tolerance
                let calculatedResult = null;
                if (param.actualValue !== undefined && param.actualValue !== null && param.actualValue.trim() !== '') {
                    const actualNum = parseFloat(param.actualValue);
                    const target = batchSpecParam.targetValue;
                    const tolerance = batchSpecParam.tolerance;
                    const toleranceType = batchSpecParam.toleranceType;
                    if (target !== null && target !== undefined && !isNaN(actualNum)) {
                        let minValue = null;
                        let maxValue = null;
                        if (toleranceType === 'PERCENTAGE' && tolerance !== null && tolerance !== undefined) {
                            minValue = target * (1 - tolerance / 100);
                            maxValue = target * (1 + tolerance / 100);
                        }
                        else if (tolerance !== null && tolerance !== undefined) {
                            minValue = target - tolerance;
                            maxValue = target + tolerance;
                        }
                        else {
                            minValue = target;
                            maxValue = target;
                        }
                        if (minValue !== null && maxValue !== null && actualNum >= minValue && actualNum <= maxValue) {
                            calculatedResult = client_1.QcParameterResult.PASS;
                        }
                        else {
                            calculatedResult = client_1.QcParameterResult.FAIL;
                        }
                    }
                }
                return {
                    batchSpecificationParameter: { connect: { id: param.batchSpecificationParameterId } },
                    actualValue: param.actualValue ?? null,
                    result: calculatedResult ?? param.result ?? null,
                    observations: param.observations || '',
                    isEnabled: param.isEnabled ?? true,
                    testMethod: param.testMethod ?? null,
                    unit: param.unit ?? null,
                    specificationText: param.specificationText ?? null,
                    targetValue: batchSpecParam.targetValue ?? null,
                    ...(param.files && param.files.length > 0
                        ? {
                            files: {
                                create: param.files.map((file) => ({
                                    fileName: file.fileName,
                                    filePath: file.filePath,
                                    fileSize: file.fileSize ?? null,
                                    mimeType: file.mimeType ?? null,
                                    uploadedById: userId,
                                })),
                            },
                        }
                        : {}),
                };
            });
        };
        // Calculate overall result from calculated parameter results
        const parameterRows = buildParameterRows(dto.parameters);
        const calculatedResults = parameterRows
            .filter((p) => p.isEnabled !== false && p.result !== null)
            .map((p) => p.result);
        const overallResult = this.calculateOverallResult(calculatedResults);
        // Create inspection attempt in transaction
        const inspection = await this.prisma.$transaction(async (tx) => {
            // A pending specification draft is superseded by the completed inspection
            await tx.qcInspection.deleteMany({
                where: { finalBatchId: dto.finalBatchId, isDraft: true },
            });
            const created = await tx.qcInspection.create({
                data: {
                    finalBatchId: dto.finalBatchId,
                    qcSpecificationId: batchSpecification.specificationId,
                    batchSpecificationId: batchSpecification.id,
                    attemptNumber,
                    parentInspectionId: parentInspection?.id ?? undefined,
                    inspectedById: userId,
                    overallResult,
                    remarks: dto.remarks || '',
                    status: overallResult,
                    isDraft: false,
                    parameters: {
                        create: parameterRows,
                    },
                },
                include: {
                    finalBatch: { include: { recipe: true, executionBatch: { include: { execution: true } } } },
                    qcSpecification: true,
                    parameters: { include: { batchSpecificationParameter: true } },
                    files: true,
                },
            });
            // Create corrective action record for retest attempts
            if (dto.correctiveAction && parentInspection) {
                await tx.qcRetestAudit.create({
                    data: {
                        qcInspectionId: created.id,
                        stage: dto.correctiveAction.stage,
                        deviation: dto.correctiveAction.deviation,
                        reason: dto.correctiveAction.reason,
                        actionTaken: dto.correctiveAction.actionTaken,
                        approvedBy: dto.correctiveAction.approvedBy,
                        ...(dto.correctiveAction.dateTime
                            ? { dateTime: new Date(dto.correctiveAction.dateTime) }
                            : {}),
                    },
                });
            }
            return created;
        });
        return {
            message: `QC Inspection attempt #${attemptNumber} saved successfully. Overall Result: ${overallResult}`,
            inspection,
            attemptNumber,
        };
    }
    calculateOverallResult(results) {
        if (results.length === 0)
            return client_1.QcStatus.FAIL;
        // If any FAIL, overall is FAIL
        if (results.some((r) => r === client_1.QcParameterResult.FAIL))
            return client_1.QcStatus.FAIL;
        // If any RETEST, overall is RETEST
        if (results.some((r) => r === client_1.QcParameterResult.RETEST))
            return client_1.QcStatus.RETEST;
        // All PASS
        return client_1.QcStatus.PASS;
    }
    async findAllInspections() {
        return this.prisma.qcInspection.findMany({
            include: {
                finalBatch: {
                    include: {
                        recipe: true,
                        executionBatch: {
                            include: {
                                execution: true,
                            },
                        },
                    },
                },
                parameters: {
                    include: {
                        batchSpecificationParameter: true,
                    },
                },
                files: true,
                retestAudits: true,
                labelInfo: true,
                inspectedBy: { select: { id: true, name: true } },
            },
            orderBy: {
                testedAt: 'desc',
            },
        });
    }
    async findInspectionById(id) {
        return this.prisma.qcInspection.findUnique({
            where: { id },
            include: {
                finalBatch: {
                    include: {
                        recipe: true,
                        executionBatch: {
                            include: {
                                execution: true,
                            },
                        },
                    },
                },
                parameters: {
                    include: {
                        batchSpecificationParameter: true,
                    },
                },
                files: true,
                retestAudits: true,
                labelInfo: true,
                inspectedBy: { select: { id: true, name: true } },
            },
        });
    }
    async saveLabelInfo(dto, userId) {
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: { id: dto.finalBatchId },
            include: { recipe: true },
        });
        if (!finalBatch) {
            throw new common_1.BadRequestException('Final Batch not found.');
        }
        if (dto.qcInspectionId) {
            const inspection = await this.prisma.qcInspection.findUnique({
                where: { id: dto.qcInspectionId },
            });
            if (!inspection) {
                throw new common_1.BadRequestException('QC Inspection not found.');
            }
            if (inspection.finalBatchId !== dto.finalBatchId) {
                throw new common_1.BadRequestException('Inspection ID does not match the provided final batch ID.');
            }
        }
        const batchNumber = finalBatch.qrId?.split('-').pop() ?? '';
        return await this.prisma.qcLabelInfo.create({
            data: {
                finalBatchId: dto.finalBatchId,
                qcInspectionId: dto.qcInspectionId ?? null,
                customerName: dto.customerName,
                partName: dto.partName,
                partNumber: dto.partNumber,
                expiryDate: new Date(dto.expiryDate),
                compoundName: dto.compoundName,
                batchNumber,
                mixingDate: finalBatch.mixingCompletedAt ?? null,
                shift: finalBatch.shift ?? null,
                qcStatus: dto.qcStatus,
            },
        });
    }
    async findLabelInfo(finalBatchId) {
        return this.prisma.qcLabelInfo.findFirst({
            where: { finalBatchId },
            orderBy: { createdAt: 'desc' },
        });
    }
    async createRetestAudit(dto, userId) {
        const inspection = await this.prisma.qcInspection.findUnique({
            where: { id: dto.qcInspectionId },
        });
        if (!inspection) {
            throw new common_1.BadRequestException('QC Inspection not found.');
        }
        return await this.prisma.qcRetestAudit.create({
            data: {
                qcInspectionId: dto.qcInspectionId,
                stage: dto.stage,
                deviation: dto.deviation,
                reason: dto.reason,
                actionTaken: dto.actionTaken,
                approvedBy: dto.approvedBy,
                ...(dto.dateTime ? { dateTime: new Date(dto.dateTime) } : {}),
            },
        });
    }
    async findRetestAudit(inspectionId) {
        return this.prisma.qcRetestAudit.findFirst({
            where: { qcInspectionId: inspectionId },
            orderBy: { dateTime: 'desc' },
        });
    }
    async saveReleaseInfo(dto, userId) {
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: { id: dto.finalBatchId },
        });
        if (!finalBatch) {
            throw new common_1.BadRequestException('Final Batch not found.');
        }
        // Check if release info already exists (save only once)
        const existing = await this.prisma.qcReleaseInfo.findFirst({
            where: { finalBatchId: dto.finalBatchId },
        });
        if (existing) {
            throw new common_1.BadRequestException('Release information already exists for this batch. It can only be saved once.');
        }
        return await this.prisma.qcReleaseInfo.create({
            data: {
                finalBatchId: dto.finalBatchId,
                releasedBy: dto.releasedBy,
                approvedBy: dto.approvedBy,
                supervisorName: dto.supervisorName,
            },
        });
    }
    async findReleaseInfo(finalBatchId) {
        return this.prisma.qcReleaseInfo.findFirst({
            where: { finalBatchId },
        });
    }
};
exports.QcService = QcService;
exports.QcService = QcService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        system_config_service_1.SystemConfigService])
], QcService);
