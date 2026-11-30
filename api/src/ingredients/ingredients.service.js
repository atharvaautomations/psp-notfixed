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
exports.IngredientService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
let IngredientService = class IngredientService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async create(data) {
        const { materialName } = data;
        const existing = await this.prisma.ingredient.findFirst({
            where: { materialName },
        });
        if (existing) {
            throw new common_1.BadRequestException(`Material "${materialName}" is already assigned to an ingredient.`);
        }
        if (data.type === 'OTHER' && !data.customType?.trim()) {
            throw new common_1.BadRequestException('Custom ingredient type is required when ingredient type is Other.');
        }
        return this.prisma.ingredient.create({
            data: {
                ...data,
                customType: data.type === 'OTHER' ? data.customType.trim() : null,
            },
        });
    }
    async findAll() {
        return this.prisma.ingredient.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
                bins: {
                    select: {
                        id: true,
                        binNumber: true,
                        minQuantity: true,
                        maxQuantity: true,
                        currentQuantity: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                },
            },
        });
    }
    async findOne(id) {
        return this.prisma.ingredient.findUnique({ where: { id } });
    }
    async delete(id) {
        const ingredient = await this.prisma.ingredient.findUnique({
            where: { id },
            include: {
                bins: true,
            },
        });
        if (!ingredient) {
            throw new common_1.NotFoundException('Ingredient not found.');
        }
        // 1. Ingredient is assigned to a bin
        if (ingredient.bins.length > 0) {
            throw new common_1.BadRequestException(`Cannot delete ${ingredient.name}. Remove its bin assignment first.`);
        }
        // 2. Ingredient is being used in a recipe
        const recipeUsage = await this.prisma.stepIngredient.count({
            where: {
                ingredientId: id,
            },
        });
        if (recipeUsage > 0) {
            throw new common_1.BadRequestException(`Cannot delete ${ingredient.name}. This ingredient is being used in a recipe.`);
        }
        // 3. Delete only when there are no dependencies
        return this.prisma.ingredient.delete({
            where: { id },
        });
    }
};
exports.IngredientService = IngredientService;
exports.IngredientService = IngredientService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], IngredientService);
