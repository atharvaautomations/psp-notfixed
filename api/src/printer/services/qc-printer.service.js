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
exports.QcPrinterService = void 0;
const common_1 = require("@nestjs/common");
const tsc_printer_client_1 = require("../transport/tsc-printer.client");
const qc_template_1 = require("../tspl/qc.template");
const printer_config_1 = require("../config/printer.config");
const prisma_service_1 = require("../../prisma/prisma.service");
let QcPrinterService = class QcPrinterService {
    constructor(tscPrinterClient, prisma) {
        this.tscPrinterClient = tscPrinterClient;
        this.prisma = prisma;
    }
    async printQcLabel(data) {
        const finalBatch = await this.prisma.finalBatch.findUnique({
            where: {
                qrId: data.qrId,
            },
            select: {
                id: true,
                mixingCompletedAt: true,
                shift: true,
                expiryDate: true,
                executionBatch: {
                    select: {
                        execution: {
                            select: {
                                productionBatchNumber: true,
                            },
                        },
                    },
                },
            },
        });
        if (!finalBatch) {
            throw new common_1.NotFoundException(`Final Batch not found for QR: ${data.qrId}`);
        }
        const qcInspection = await this.prisma.qcInspection.findFirst({
            where: {
                finalBatchId: finalBatch.id,
            },
            orderBy: {
                testedAt: 'desc',
            },
            select: {
                testedAt: true,
            },
        });
        if (!qcInspection) {
            throw new common_1.NotFoundException(`QC Inspection not found for QR: ${data.qrId}`);
        }
        // Fetch label info if available
        const labelInfo = await this.prisma.qcLabelInfo.findFirst({
            where: { finalBatchId: finalBatch.id },
            orderBy: { createdAt: 'desc' },
        });
        const completedAt = finalBatch.mixingCompletedAt ?? qcInspection.testedAt;
        const tspl = (0, qc_template_1.buildQcLabel)({
            ...data,
            completedAt,
            batchNumber: finalBatch.executionBatch?.execution?.productionBatchNumber ?? String(data.batchNumber ?? ''),
            mixingDate: finalBatch.mixingCompletedAt ? formatDate(finalBatch.mixingCompletedAt) : undefined,
            shift: finalBatch.shift ?? undefined,
            expiryDate: labelInfo?.expiryDate ? formatDate(labelInfo.expiryDate) : data.expiryDate,
            customerName: labelInfo?.customerName ?? data.customerName,
            partName: labelInfo?.partName ?? data.partName,
            partNumber: labelInfo?.partNumber ?? data.partNumber,
            compoundName: labelInfo?.compoundName ?? data.compoundName,
        });
        const printer = printer_config_1.PRINTERS.qc;
        await this.tscPrinterClient.send(printer.ip, printer.port, tspl);
    }
};
exports.QcPrinterService = QcPrinterService;
exports.QcPrinterService = QcPrinterService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [tsc_printer_client_1.TscPrinterClient,
        prisma_service_1.PrismaService])
], QcPrinterService);
function formatDate(value) {
    const date = new Date(value);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
}
