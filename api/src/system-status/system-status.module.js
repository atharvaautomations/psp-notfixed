"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SystemStatusModule = void 0;
const common_1 = require("@nestjs/common");
const system_status_controller_1 = require("./system-status.controller");
const system_status_service_1 = require("./system-status.service");
const printer_status_service_1 = require("../printer/printer-status.service");
let SystemStatusModule = class SystemStatusModule {
};
exports.SystemStatusModule = SystemStatusModule;
exports.SystemStatusModule = SystemStatusModule = __decorate([
    (0, common_1.Module)({
        controllers: [system_status_controller_1.SystemStatusController],
        providers: [system_status_service_1.SystemStatusService, printer_status_service_1.PrinterStatusService],
    })
], SystemStatusModule);
