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
exports.InwardPrinterService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma/prisma.service");
const activity_log_service_1 = require("../../activity-log/activity-log.service");
const tsc_printer_client_1 = require("../transport/tsc-printer.client");
const printer_config_1 = require("../config/printer.config");
const inward_template_1 = require("../tspl/inward.template");
let InwardPrinterService = class InwardPrinterService {
    constructor(prisma, tscPrinterClient, activityLog) {
        this.prisma = prisma;
        this.tscPrinterClient = tscPrinterClient;
        this.activityLog = activityLog;
    }
    async safeLog(data) {
        try {
            await this.activityLog.log(data);
        }
        catch (error) {
            // Logging must never break label printing.
            console.error('Activity log failed for label print:', error);
        }
    }
    async printLabel(qrId) {
        try {
            const labelData = await this.getLabelData(qrId);
            const tspl = (0, inward_template_1.generateTSPL)(labelData);
            const printer = printer_config_1.PRINTERS.inward;
            await this.tscPrinterClient.send(printer.ip, printer.port, tspl);
        }
        catch (error) {
            await this.safeLog({
                moduleType: 'printer',
                activityType: 'label_print',
                qrId,
                status: 'Failed',
                errorMessage: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
        await this.safeLog({
            moduleType: 'printer',
            activityType: 'label_print',
            qrId,
            status: 'Success',
        });
    }
    async printBatch(qrCodes) {
        // Consumed labels can never be reprinted, even if a stale UI asks for it.
        const existing = await this.prisma.inwardQrCode.findMany({
            where: { qrId: { in: qrCodes.map((qr) => qr.qrId) } },
            select: { qrId: true, state: true },
        });
        const consumed = new Set(existing
            .filter((qr) => qr.state === 'CONSUMED')
            .map((qr) => qr.qrId));
        let printed = 0;
        for (const qr of qrCodes) {
            if (consumed.has(qr.qrId)) {
                await this.safeLog({
                    moduleType: 'printer',
                    activityType: 'label_print',
                    qrId: qr.qrId,
                    status: 'Failed',
                    errorMessage: 'Label is consumed and cannot be printed.',
                });
                continue;
            }
            await this.printLabel(qr.qrId);
            printed += 1;
            // Small delay between prints
            await new Promise((resolve) => setTimeout(resolve, 500));
        }
        return printed;
    }
    async getLabelData(qrId) {
        const qr = await this.prisma.inwardQrCode.findUnique({
            where: { qrId },
            select: {
                qrId: true,
                state: true,
                bagNo: true,
                inward: {
                    select: {
                        id: true,
                        materialName: true,
                        batchNumber: true,
                        batchDate: true,
                        grnNumber: true,
                        grnDate: true,
                        supplierName: true,
                        bagWeight: true,
                        quantity: true,
                        unit: true,
                        shelfLife: true,
                        mfgDate: true,
                        expDate: true,
                        storedAsWhole: true,
                    },
                },
            },
        });
        if (!qr?.inward) {
            throw new Error(`No inward record found for QR ${qrId}`);
        }
        if (qr.state === 'CONSUMED') {
            throw new common_1.BadRequestException(`Label for QR ${qrId} is consumed and cannot be printed.`);
        }
        return {
            qrId,
            inwardId: qr.inward.id,
            materialName: qr.inward.materialName,
            batchNumber: qr.inward.batchNumber,
            batchDate: qr.inward.batchDate,
            grnNumber: qr.inward.grnNumber,
            grnDate: qr.inward.grnDate,
            supplierName: qr.inward.supplierName,
            bagWeight: qr.inward.bagWeight,
            quantity: qr.inward.quantity,
            unit: qr.inward.unit,
            shelfLife: qr.inward.shelfLife,
            mfgDate: qr.inward.mfgDate,
            expDate: qr.inward.expDate,
            storedAsWhole: qr.inward.storedAsWhole,
            bagNumber: qr.bagNo ?? undefined,
            julianDate: (0, inward_template_1.getJulianDate)(new Date()),
        };
    }
};
exports.InwardPrinterService = InwardPrinterService;
exports.InwardPrinterService = InwardPrinterService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        tsc_printer_client_1.TscPrinterClient,
        activity_log_service_1.ActivityLogService])
], InwardPrinterService);
