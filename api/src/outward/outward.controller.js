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
exports.OutwardController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const outward_service_1 = require("./outward.service");
const create_outward_dto_1 = require("./dto/create-outward.dto");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
let OutwardController = class OutwardController {
    constructor(outwardService) {
        this.outwardService = outwardService;
    }
    create(data) {
        return this.outwardService.create(data);
    }
    createFromRequisition(requisitionId, req) {
        return this.outwardService.createFromRequisition(requisitionId, {
            userId: req.user.id,
            username: req.user.username,
        });
    }
    findAll() {
        return this.outwardService.findAll();
    }
    async getAnalytics() {
        return this.outwardService.getAnalytics();
    }
    findOne(id) {
        return this.outwardService.findOne(id);
    }
    async scanQr(body) {
        return this.outwardService.scanQr(body.outwardId, body.qrId);
    }
    remove(id) {
        return this.outwardService.remove(id);
    }
};
exports.OutwardController = OutwardController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_outward_dto_1.CreateOutwardDto]),
    __metadata("design:returntype", void 0)
], OutwardController.prototype, "create", null);
__decorate([
    (0, common_1.Post)('from-requisition/:requisitionId'),
    __param(0, (0, common_1.Param)('requisitionId', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], OutwardController.prototype, "createFromRequisition", null);
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], OutwardController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)('/analytics'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], OutwardController.prototype, "getAnalytics", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], OutwardController.prototype, "findOne", null);
__decorate([
    (0, common_1.Post)('scan-qr'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], OutwardController.prototype, "scanQr", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], OutwardController.prototype, "remove", null);
exports.OutwardController = OutwardController = __decorate([
    (0, common_1.Controller)('outward'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __metadata("design:paramtypes", [outward_service_1.OutwardService])
], OutwardController);
