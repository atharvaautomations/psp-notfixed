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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrinterController = void 0;
const common_1 = require("@nestjs/common");
const printer_service_1 = require("./printer.service");
const weighing_printer_service_1 = require("./services/weighing-printer.service");
const mixing_printer_service_1 = require("./services/mixing-printer.service");
const qc_printer_service_1 = require("./services/qc-printer.service");
let PrinterController = class PrinterController {
    constructor(printerService, weighingPrinterService, mixingPrinterService, qcPrinterService) {
        this.printerService = printerService;
        this.weighingPrinterService = weighingPrinterService;
        this.mixingPrinterService = mixingPrinterService;
        this.qcPrinterService = qcPrinterService;
    }
    async printLabel(body) {
        await this.printerService.printLabel(body.qrId);
        return { success: true, message: 'Label printed successfully' };
    }
    async printQcLabel(body) {
        await this.qcPrinterService.printQcLabel(body);
        return { success: true, message: 'QC label printed successfully' };
    }
    async printBatch(body) {
        const printed = await this.printerService.printBatch(body.qrCodes);
        return {
            success: true,
            printed,
            message: `${printed} label(s) printed successfully`,
        };
    }
    async printWeighing(body) {
        await this.weighingPrinterService.printLabel(body.qrId);
        return {
            success: true,
        };
    }
    async printWeighingBatch(body) {
        await this.weighingPrinterService.printBatch(body.qrCodes);
        return {
            success: true,
        };
    }
    async printMasterBatch(body) {
        return this.mixingPrinterService.printMasterBatch(body);
    }
    async printFinalBatch(body) {
        return this.mixingPrinterService.printFinalBatch(body);
    }
    async testPrinter() {
        const connected = await this.printerService.testConnection();
        return { connected };
    }
    async getStatus() {
        return this.printerService.getStatus();
    }
    async getNetworkInfo() {
        const info = await this.printerService.getNetworkInfo();
        return { info };
    }
};
exports.PrinterController = PrinterController;
__decorate([
    (0, common_1.Post)('print'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "printLabel", null);
__decorate([
    (0, common_1.Post)('qc/print'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "printQcLabel", null);
__decorate([
    (0, common_1.Post)('print-batch'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "printBatch", null);
__decorate([
    (0, common_1.Post)('weighing/print'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "printWeighing", null);
__decorate([
    (0, common_1.Post)('weighing/print-batch'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "printWeighingBatch", null);
__decorate([
    (0, common_1.Post)('mixing/master-batch'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "printMasterBatch", null);
__decorate([
    (0, common_1.Post)('mixing/final-batch'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "printFinalBatch", null);
__decorate([
    (0, common_1.Get)('test'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "testPrinter", null);
__decorate([
    (0, common_1.Get)('status'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "getStatus", null);
__decorate([
    (0, common_1.Get)('network-info'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PrinterController.prototype, "getNetworkInfo", null);
exports.PrinterController = PrinterController = __decorate([
    (0, common_1.Controller)('printer'),
    __metadata("design:paramtypes", [printer_service_1.PrinterService,
        weighing_printer_service_1.WeighingPrinterService,
        mixing_printer_service_1.MixingPrinterService,
        qc_printer_service_1.QcPrinterService])
], PrinterController);
