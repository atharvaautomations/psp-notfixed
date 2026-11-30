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
exports.BinService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
let BinService = class BinService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async assignBin(dto) {
        const { binNumber, ingredientId, minQuantity, maxQuantity } = dto;
        // 1. Validate Quantities
        if (minQuantity <= 0)
            throw new common_1.BadRequestException('Minimum quantity must be greater than 0');
        if (maxQuantity <= minQuantity)
            throw new common_1.BadRequestException('Maximum quantity must be greater than minimum quantity');
        // 2. Check for duplicate bin number
        const existingBinByNumber = await this.prisma.binAssignment.findUnique({
            where: { binNumber },
        });
        if (existingBinByNumber)
            throw new common_1.BadRequestException(`Bin ${binNumber} is already assigned.`);
        // 3. Check if ingredient already assigned
        const existingBinByIngredient = await this.prisma.binAssignment.findUnique({
            where: { ingredientId },
        });
        if (existingBinByIngredient)
            throw new common_1.BadRequestException('This ingredient already has a bin assigned.');
        // 4. Create new assignment
        const assignment = await this.prisma.binAssignment.create({
            data: {
                binNumber,
                ingredientId,
                minQuantity,
                maxQuantity,
                currentQuantity: 0,
            },
            include: { ingredient: true },
        });
        return {
            message: `Bin ${binNumber} assigned to ingredient ${assignment.ingredient.name || assignment.ingredient.ingredientCode}`,
            assignment,
        };
    }
    async findAll() {
        return this.prisma.binAssignment.findMany({
            include: {
                ingredient: true,
            },
            orderBy: { binNumber: 'asc' },
        });
    }
    async update(id, data) {
        const { binNumber, ingredientId, minQuantity, maxQuantity } = data;
        const existing = await this.prisma.binAssignment.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new common_1.BadRequestException('Bin assignment not found.');
        }
        const newBinNumber = binNumber ?? existing.binNumber;
        const newIngredientId = ingredientId ?? existing.ingredientId;
        const newMinQuantity = minQuantity ?? existing.minQuantity;
        const newMaxQuantity = maxQuantity ?? existing.maxQuantity;
        // 1. Validate quantities
        if (newMinQuantity <= 0) {
            throw new common_1.BadRequestException('Minimum quantity must be greater than 0');
        }
        if (newMaxQuantity <= newMinQuantity) {
            throw new common_1.BadRequestException('Maximum quantity must be greater than minimum quantity');
        }
        if ((data.currentQuantity ?? existing.currentQuantity) > newMaxQuantity) {
            throw new common_1.BadRequestException('Current quantity exceeds the new maximum capacity.');
        }
        // 2. Bin number change safety
        if (newBinNumber !== existing.binNumber) {
            const binConflict = await this.prisma.binAssignment.findUnique({
                where: { binNumber: newBinNumber },
            });
            if (binConflict) {
                throw new common_1.BadRequestException(`Bin number ${newBinNumber} is already assigned to a different ingredient.`);
            }
        }
        // 3. Ingredient reassignment safety
        if (newIngredientId !== existing.ingredientId) {
            // New ingredient must not already be assigned
            const ingredientConflict = await this.prisma.binAssignment.findUnique({
                where: {
                    ingredientId: newIngredientId,
                },
            });
            if (ingredientConflict && ingredientConflict.id !== id) {
                throw new common_1.BadRequestException('This ingredient is already assigned to another bin.');
            }
            // Current ingredient must not still be needed
            // by any active weighing execution.
            const activeWeighingUsage = await this.prisma.executionIngredient.count({
                where: {
                    ingredientId: existing.ingredientId,
                    actualQuantity: null,
                    executionBatch: {
                        execution: {
                            status: {
                                in: ['PENDING', 'RUNNING'],
                            },
                        },
                    },
                },
            });
            if (activeWeighingUsage > 0) {
                throw new common_1.BadRequestException('Cannot change this bin assignment because the current ingredient is still required for an active weighing execution.');
            }
        }
        return this.prisma.binAssignment.update({
            where: { id },
            data: {
                binNumber: newBinNumber,
                ingredientId: newIngredientId,
                minQuantity: newMinQuantity,
                maxQuantity: newMaxQuantity,
                currentQuantity: data.currentQuantity,
            },
            include: {
                ingredient: true,
            },
        });
    }
    // --- Utility Methods ---
    async getAvailableBins() {
        // assuming fixed 50 bins labeled "B1" to "B50"
        const allBins = Array.from({ length: 50 }, (_, i) => `B${i + 1}`);
        const assigned = await this.prisma.binAssignment.findMany({
            select: { binNumber: true },
        });
        const assignedSet = new Set(assigned.map((b) => b.binNumber));
        return allBins.filter((b) => !assignedSet.has(b));
    }
    async getUnassignedIngredients() {
        const all = await this.prisma.ingredient.findMany({
            select: {
                id: true,
                ingredientCode: true,
                name: true,
                materialName: true,
            },
        });
        const assigned = await this.prisma.binAssignment.findMany({
            select: { ingredientId: true },
        });
        const assignedSet = new Set(assigned.map((b) => b.ingredientId));
        return all.filter((ing) => !assignedSet.has(ing.id));
    }
    async getBinStatus() {
        const allBins = Array.from({ length: 50 }, (_, i) => `B${i + 1}`);
        const assigned = await this.prisma.binAssignment.findMany({
            include: { ingredient: true },
        });
        const assignedMap = new Map(assigned.map((b) => [b.binNumber, b]));
        return allBins.map((binNumber) => {
            const assignedBin = assignedMap.get(binNumber);
            if (!assignedBin) {
                return {
                    binNumber,
                    status: 'EMPTY',
                    ingredient: null,
                    currentQuantity: 0,
                    minQuantity: 0,
                    maxQuantity: 0,
                    fillPercent: 0,
                };
            }
            const { ingredient, currentQuantity, minQuantity, maxQuantity } = assignedBin;
            const fillPercent = Math.min(100, Math.max(0, (currentQuantity / maxQuantity) * 100));
            return {
                binNumber,
                status: 'ASSIGNED',
                ingredient,
                currentQuantity,
                minQuantity,
                maxQuantity,
                fillPercent,
            };
        });
    }
};
exports.BinService = BinService;
exports.BinService = BinService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], BinService);
