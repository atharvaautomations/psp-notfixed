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
exports.RequisitionController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const requisition_service_1 = require("./requisition.service");
const create_requisition_dto_1 = require("./dto/create-requisition.dto");
const update_requisition_dto_1 = require("./dto/update-requisition.dto");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
let RequisitionController = class RequisitionController {
    constructor(requisitionService) {
        this.requisitionService = requisitionService;
    }
    create(dto, req) {
        return this.requisitionService.create(dto, {
            userId: req.user.id,
            username: req.user.username,
        });
    }
    findAll(search, status, sort) {
        return this.requisitionService.findAll({ search, status, sort });
    }
    findOne(id) {
        return this.requisitionService.findOne(id);
    }
    update(id, dto, req) {
        return this.requisitionService.update(id, dto, {
            userId: req.user.id,
            username: req.user.username,
        });
    }
    remove(id, req) {
        return this.requisitionService.remove(id, {
            userId: req.user.id,
            username: req.user.username,
        });
    }
    approve(id, req) {
        return this.requisitionService.approve(id, {
            userId: req.user.id,
            username: req.user.username,
        });
    }
    reject(id, body, req) {
        return this.requisitionService.reject(id, {
            userId: req.user.id,
            username: req.user.username,
        }, body?.reason);
    }
    fulfill(id, req) {
        return this.requisitionService.fulfill(id, {
            userId: req.user.id,
            username: req.user.username,
        });
    }
    linkOutward(id, outwardId, req) {
        return this.requisitionService.linkOutward(id, outwardId, {
            userId: req.user.id,
            username: req.user.username,
        });
    }
};
exports.RequisitionController = RequisitionController;
__decorate([
    (0, common_1.Post)(),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_requisition_dto_1.CreateRequisitionDto, Object]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.QUALITY_CONTROL, client_1.UserRole.SUPER_ADMIN),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('status')),
    __param(2, (0, common_1.Query)('sort')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.QUALITY_CONTROL, client_1.UserRole.SUPER_ADMIN),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "findOne", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, update_requisition_dto_1.UpdateRequisitionDto, Object]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "remove", null);
__decorate([
    (0, common_1.Patch)(':id/approve'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.SUPER_ADMIN),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "approve", null);
__decorate([
    (0, common_1.Patch)(':id/reject'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.SUPER_ADMIN),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "reject", null);
__decorate([
    (0, common_1.Patch)(':id/fulfill'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "fulfill", null);
__decorate([
    (0, common_1.Patch)(':id/link-outward/:outwardId'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('outwardId', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, Object]),
    __metadata("design:returntype", void 0)
], RequisitionController.prototype, "linkOutward", null);
exports.RequisitionController = RequisitionController = __decorate([
    (0, common_1.Controller)('requisition'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [requisition_service_1.RequisitionService])
], RequisitionController);
