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
exports.InwardController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const inward_service_1 = require("./inward.service");
const create_inward_dto_1 = require("./dto/create-inward.dto");
const update_inward_dto_1 = require("./dto/update-inward.dto");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
let InwardController = class InwardController {
    constructor(inwardService) {
        this.inwardService = inwardService;
    }
    create(dto, req) {
        return this.inwardService.create(dto, {
            userId: req.user.id,
            username: req.user.username,
        });
    }
    findAll(search, status, sort, unit) {
        if (search || status || sort || unit) {
            return this.inwardService.findAllFiltered(search, status, sort, unit);
        }
        return this.inwardService.findAll();
    }
    // Inventory page
    async getStock() {
        return this.inwardService.getStock();
    }
    // Inventory/dashboard analytics
    async getAnalytics() {
        return this.inwardService.getAnalytics();
    }
    async getMaterials() {
        return this.inwardService.getMaterials();
    }
    async getSuppliers() {
        return this.inwardService.getSuppliers();
    }
    async getAvailableBags(material) {
        return this.inwardService.getAvailableBags(material);
    }
    async getAvailableBagsByInward(inwardId) {
        return this.inwardService.getAvailableBagsByInward(inwardId);
    }
    async getAvailableForOutward() {
        return this.inwardService.getAvailableForOutward();
    }
    // QR Preview page
    async getQrByQrId(qrId) {
        console.log('\n========== 📱 QR LOOKUP ENDPOINT HIT ==========');
        console.log('🔍 Controller received QR ID:', qrId);
        console.log('⏱️ Timestamp:', new Date().toISOString());
        try {
            const result = await this.inwardService.getQrByQrId(qrId);
            console.log('✅ Service returned result');
            return result;
        }
        catch (error) {
            console.error('❌ Controller error:', error.message);
            throw error;
        }
    }
    findOne(id) {
        return this.inwardService.findOne(id);
    }
    update(id, dto) {
        return this.inwardService.update(id, dto);
    }
    remove(id) {
        return this.inwardService.remove(id);
    }
    // Used for QR preview / re-print
    getQrCodes(id) {
        return this.inwardService.getQrCodesByInward(id);
    }
};
exports.InwardController = InwardController;
__decorate([
    (0, common_1.Post)(),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_inward_dto_1.CreateInwardDto, Object]),
    __metadata("design:returntype", void 0)
], InwardController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('status')),
    __param(2, (0, common_1.Query)('sort')),
    __param(3, (0, common_1.Query)('unit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", void 0)
], InwardController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)('/stock'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.QUALITY_CONTROL),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InwardController.prototype, "getStock", null);
__decorate([
    (0, common_1.Get)('/analytics'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.QUALITY_CONTROL),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InwardController.prototype, "getAnalytics", null);
__decorate([
    (0, common_1.Get)('materials'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InwardController.prototype, "getMaterials", null);
__decorate([
    (0, common_1.Get)('suppliers'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InwardController.prototype, "getSuppliers", null);
__decorate([
    (0, common_1.Get)('available-bags/:material'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('material')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], InwardController.prototype, "getAvailableBags", null);
__decorate([
    (0, common_1.Get)('available-bags-by-inward/:inwardId'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('inwardId', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", Promise)
], InwardController.prototype, "getAvailableBagsByInward", null);
__decorate([
    (0, common_1.Get)('available-for-outward'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], InwardController.prototype, "getAvailableForOutward", null);
__decorate([
    (0, common_1.Get)('qr/:qrId'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.QUALITY_CONTROL),
    __param(0, (0, common_1.Param)('qrId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], InwardController.prototype, "getQrByQrId", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], InwardController.prototype, "findOne", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, update_inward_dto_1.UpdateInwardDto]),
    __metadata("design:returntype", void 0)
], InwardController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], InwardController.prototype, "remove", null);
__decorate([
    (0, common_1.Get)(':id/qrs'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.QUALITY_CONTROL),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], InwardController.prototype, "getQrCodes", null);
exports.InwardController = InwardController = __decorate([
    (0, common_1.Controller)('inward'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [inward_service_1.InwardService])
], InwardController);
