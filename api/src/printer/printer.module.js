"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrinterModule = void 0;
const common_1 = require("@nestjs/common");
const printer_controller_1 = require("./printer.controller");
const printer_service_1 = require("./printer.service");
const activity_log_module_1 = require("../activity-log/activity-log.module");
const tsc_printer_client_1 = require("./transport/tsc-printer.client");
const printer_status_service_1 = require("./services/printer-status.service");
const inward_printer_service_1 = require("./services/inward-printer.service");
const weighing_printer_service_1 = require("./services/weighing-printer.service");
const mixing_printer_service_1 = require("./services/mixing-printer.service");
const qc_printer_service_1 = require("./services/qc-printer.service");
const prisma_service_1 = require("../prisma/prisma.service");
let PrinterModule = class PrinterModule {
};
exports.PrinterModule = PrinterModule;
exports.PrinterModule = PrinterModule = __decorate([
    (0, common_1.Module)({
        imports: [activity_log_module_1.ActivityLogModule],
        controllers: [printer_controller_1.PrinterController],
        providers: [
            prisma_service_1.PrismaService,
            printer_service_1.PrinterService,
            weighing_printer_service_1.WeighingPrinterService,
            inward_printer_service_1.InwardPrinterService,
            printer_status_service_1.PrinterStatusService,
            tsc_printer_client_1.TscPrinterClient,
            mixing_printer_service_1.MixingPrinterService,
            qc_printer_service_1.QcPrinterService,
        ],
        exports: [printer_service_1.PrinterService],
    })
], PrinterModule);
