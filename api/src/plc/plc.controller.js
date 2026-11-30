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
exports.PlcController = void 0;
const common_1 = require("@nestjs/common");
const plc_service_1 = require("./plc.service");
const inward_service_1 = require("../inward/inward.service");
const prisma_service_1 = require("../prisma/prisma.service");
let PlcController = class PlcController {
    constructor(plcService, inwardService, prisma) {
        this.plcService = plcService;
        this.inwardService = inwardService;
        this.prisma = prisma;
    }
    async getRegisters(start = 0, count = 10) {
        return this.plcService.readRegisters(Number(start), Number(count));
    }
    async writeRegister(body) {
        return this.plcService.writeRegister(body.address, body.value);
    }
    async closeAllBins() {
        const start = 4636;
        const end = 4637;
        const writes = [];
        for (let addr = start; addr <= end; addr++) {
            writes.push(await this.plcService.writeRegister(addr, 1));
        }
        return { ok: true, writes: writes.length };
    }
    async openAllBins() {
        const start = 4636;
        const end = 4637;
        const writes = [];
        for (let addr = start; addr <= end; addr++) {
            writes.push(await this.plcService.writeRegister(addr, 2));
        }
        return { ok: true, writes: writes.length };
    }
    async debugD350() {
        return this.plcService.readD350Debug();
    }
    async debugD350ToD360() {
        return this.plcService.readD350ToD360Debug();
    }
    async processD350() {
        return this.plcService.processDI350();
    }
    async scanRegisters() {
        return this.plcService.scanAvailableRegisters();
    }
};
exports.PlcController = PlcController;
__decorate([
    (0, common_1.Get)('registers'),
    __param(0, (0, common_1.Query)('start')),
    __param(1, (0, common_1.Query)('count')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], PlcController.prototype, "getRegisters", null);
__decorate([
    (0, common_1.Post)('write'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PlcController.prototype, "writeRegister", null);
__decorate([
    (0, common_1.Post)('close-bins'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PlcController.prototype, "closeAllBins", null);
__decorate([
    (0, common_1.Post)('open-bins'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PlcController.prototype, "openAllBins", null);
__decorate([
    (0, common_1.Get)('debug/d350'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PlcController.prototype, "debugD350", null);
__decorate([
    (0, common_1.Get)('debug/d350-d360'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PlcController.prototype, "debugD350ToD360", null);
__decorate([
    (0, common_1.Post)('test/process-d350'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PlcController.prototype, "processD350", null);
__decorate([
    (0, common_1.Get)('debug/scan-registers'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PlcController.prototype, "scanRegisters", null);
exports.PlcController = PlcController = __decorate([
    (0, common_1.Controller)('plc'),
    __metadata("design:paramtypes", [plc_service_1.PlcService,
        inward_service_1.InwardService,
        prisma_service_1.PrismaService])
], PlcController);
