"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QcModule = void 0;
const common_1 = require("@nestjs/common");
const qc_controller_1 = require("./qc.controller");
const qc_service_1 = require("./qc.service");
const prisma_service_1 = require("../prisma/prisma.service");
const system_config_module_1 = require("../system-config/system-config.module");
let QcModule = class QcModule {
};
exports.QcModule = QcModule;
exports.QcModule = QcModule = __decorate([
    (0, common_1.Module)({
        controllers: [qc_controller_1.QcController],
        providers: [qc_service_1.QcService, prisma_service_1.PrismaService],
        imports: [system_config_module_1.SystemConfigModule],
    })
], QcModule);
