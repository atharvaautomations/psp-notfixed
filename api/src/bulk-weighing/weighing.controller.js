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
exports.WeighingController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const scan_qr_dto_1 = require("./dto/scan-qr.dto");
const weighing_service_1 = require("./weighing.service");
const complete_weighing_dto_1 = require("./dto/complete-weighing.dto");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const current_user_decorator_1 = require("../auth/current-user.decorator");
let WeighingController = class WeighingController {
    constructor(weighingService) {
        this.weighingService = weighingService;
    }
    // PLC/service endpoint - don't add user JWT guard yet
    scan(dto) {
        return this.weighingService.scan(dto);
    }
    // PLC/service endpoint - don't add user JWT guard yet
    complete(dto) {
        return this.weighingService.complete(dto);
    }
    findAllExecutions(user) {
        return this.weighingService.findAllExecutions(user);
    }
    getFinalBatchQrs(id) {
        return this.weighingService.getFinalBatchQrs(id);
    }
};
exports.WeighingController = WeighingController;
__decorate([
    (0, common_1.Post)('scan'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [scan_qr_dto_1.ScanQrDto]),
    __metadata("design:returntype", void 0)
], WeighingController.prototype, "scan", null);
__decorate([
    (0, common_1.Post)('complete'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [complete_weighing_dto_1.CompleteWeighingDto]),
    __metadata("design:returntype", void 0)
], WeighingController.prototype, "complete", null);
__decorate([
    (0, common_1.Get)('executions'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.OPERATOR),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WeighingController.prototype, "findAllExecutions", null);
__decorate([
    (0, common_1.Get)('executions/:id/final-batch-qrs'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.OPERATOR),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], WeighingController.prototype, "getFinalBatchQrs", null);
exports.WeighingController = WeighingController = __decorate([
    (0, common_1.Controller)('weighing'),
    __metadata("design:paramtypes", [weighing_service_1.WeighingService])
], WeighingController);
