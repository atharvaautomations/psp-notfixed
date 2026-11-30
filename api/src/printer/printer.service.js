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
exports.PrinterService = void 0;
const common_1 = require("@nestjs/common");
const printer_status_service_1 = require("./services/printer-status.service");
const inward_printer_service_1 = require("./services/inward-printer.service");
let PrinterService = class PrinterService {
    constructor(inwardPrinterService, printerStatusService) {
        this.inwardPrinterService = inwardPrinterService;
        this.printerStatusService = printerStatusService;
    }
    printLabel(qrId) {
        return this.inwardPrinterService.printLabel(qrId);
    }
    printBatch(qrCodes) {
        return this.inwardPrinterService.printBatch(qrCodes);
    }
    testConnection() {
        return this.printerStatusService.testConnection();
    }
    getStatus() {
        return this.printerStatusService.getStatus();
    }
    getNetworkInfo() {
        return this.printerStatusService.getNetworkInfo();
    }
};
exports.PrinterService = PrinterService;
exports.PrinterService = PrinterService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [inward_printer_service_1.InwardPrinterService,
        printer_status_service_1.PrinterStatusService])
], PrinterService);
