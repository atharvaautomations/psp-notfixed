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
exports.WeighingPrinterService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma/prisma.service");
const tsc_printer_client_1 = require("../transport/tsc-printer.client");
const printer_config_1 = require("../config/printer.config");
const weighing_template_1 = require("../tspl/weighing.template");
let WeighingPrinterService = class WeighingPrinterService {
    constructor(prisma, tscPrinterClient) {
        this.prisma = prisma;
        this.tscPrinterClient = tscPrinterClient;
    }
    async getLabelData(qrId) {
        const executionIngredient = await this.prisma.executionIngredient.findUnique({
            where: {
                qrId,
            },
            include: {
                ingredient: {
                    include: {
                        bins: {
                            take: 1,
                        },
                    },
                },
                executionBatch: {
                    include: {
                        execution: {
                            include: {
                                recipe: true,
                            },
                        },
                    },
                },
                recipeStep: true,
            },
        });
        if (!executionIngredient) {
            throw new Error(`QR ${qrId} not found.`);
        }
        return {
            qrId: executionIngredient.qrId,
            recipeCode: executionIngredient.executionBatch.execution.recipe.recipeCode,
            executionCode: executionIngredient.executionBatch.execution.executionCode,
            batchNumber: executionIngredient.executionBatch.batchNumber,
            ingredientName: executionIngredient.ingredient.name,
            binNumber: executionIngredient.ingredient.bins[0]?.binNumber ?? '-',
            sequenceNumber: executionIngredient.recipeStep.sequenceNumber,
            sequenceModule: executionIngredient.recipeStep.stepType,
            quantity: executionIngredient.expectedQuantity,
            tolerance: executionIngredient.tolerance,
            julianDate: this.getJulianDate(new Date()),
            mode: executionIngredient.executionBatch.execution.mode,
        };
    }
    async printLabel(qrId) {
        const labelData = await this.getLabelData(qrId);
        const tspl = (0, weighing_template_1.generateWeighingTSPL)(labelData);
        const printer = printer_config_1.PRINTERS.weighing;
        await this.tscPrinterClient.send(printer.ip, printer.port, tspl);
    }
    async printBatch(qrCodes) {
        for (const qr of qrCodes) {
            await this.printLabel(qr.qrId);
            await new Promise((resolve) => setTimeout(resolve, 500));
        }
    }
    getJulianDate(date) {
        const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 0));
        const diff = date.getTime() - start.getTime();
        const oneDay = 1000 * 60 * 60 * 24;
        const dayOfYear = Math.floor(diff / oneDay);
        return `${String(date.getUTCFullYear()).slice(-2)}${String(dayOfYear).padStart(3, '0')}`;
    }
};
exports.WeighingPrinterService = WeighingPrinterService;
exports.WeighingPrinterService = WeighingPrinterService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        tsc_printer_client_1.TscPrinterClient])
], WeighingPrinterService);
