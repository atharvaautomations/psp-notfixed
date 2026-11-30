"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlcModule = void 0;
const common_1 = require("@nestjs/common");
const plc_controller_1 = require("./plc.controller");
const plc_service_1 = require("./plc.service");
const inward_module_1 = require("../inward/inward.module");
const prisma_service_1 = require("../prisma/prisma.service");
let PlcModule = class PlcModule {
};
exports.PlcModule = PlcModule;
exports.PlcModule = PlcModule = __decorate([
    (0, common_1.Module)({
        imports: [inward_module_1.InwardModule],
        controllers: [plc_controller_1.PlcController],
        providers: [plc_service_1.PlcService, prisma_service_1.PrismaService],
    })
], PlcModule);
