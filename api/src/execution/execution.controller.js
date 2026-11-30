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
exports.ExecutionController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const execution_service_1 = require("./execution.service");
const create_execution_dto_1 = require("./dto/create-execution.dto");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
let ExecutionController = class ExecutionController {
    constructor(executionService) {
        this.executionService = executionService;
    }
    create(dto) {
        return this.executionService.create(dto);
    }
    start(id, req) {
        return this.executionService.startExecution(id, req.user.id);
    }
    findExecutionQrs(id) {
        return this.executionService.findExecutionQrs(id);
    }
    getTrackingList() {
        return this.executionService.getTrackingList();
    }
    getTracking(id) {
        return this.executionService.getTracking(id);
    }
    getExecutionDetail(id) {
        return this.executionService.getExecutionDetail(id);
    }
    updateExecution(id, dto) {
        return this.executionService.updateExecution(id, dto);
    }
    deleteExecution(id) {
        return this.executionService.deleteExecution(id);
    }
};
exports.ExecutionController = ExecutionController;
__decorate([
    (0, common_1.Post)(),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_execution_dto_1.CreateExecutionDto]),
    __metadata("design:returntype", void 0)
], ExecutionController.prototype, "create", null);
__decorate([
    (0, common_1.Post)(':id/start'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.OPERATOR, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ExecutionController.prototype, "start", null);
__decorate([
    (0, common_1.Get)(':id/qrs'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.OPERATOR, client_1.UserRole.QUALITY_CONTROL),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], ExecutionController.prototype, "findExecutionQrs", null);
__decorate([
    (0, common_1.Get)('tracking'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.OPERATOR, client_1.UserRole.QUALITY_CONTROL),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ExecutionController.prototype, "getTrackingList", null);
__decorate([
    (0, common_1.Get)(':id/tracking'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.OPERATOR, client_1.UserRole.QUALITY_CONTROL),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], ExecutionController.prototype, "getTracking", null);
__decorate([
    (0, common_1.Get)(':id/detail'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.OPERATOR, client_1.UserRole.QUALITY_CONTROL),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], ExecutionController.prototype, "getExecutionDetail", null);
__decorate([
    (0, common_1.Put)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ExecutionController.prototype, "updateExecution", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], ExecutionController.prototype, "deleteExecution", null);
exports.ExecutionController = ExecutionController = __decorate([
    (0, common_1.Controller)('executions'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [execution_service_1.ExecutionService])
], ExecutionController);
