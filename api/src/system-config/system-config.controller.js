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
exports.SystemConfigController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const system_config_service_1 = require("./system-config.service");
const update_device_dto_1 = require("./dto/update-device.dto");
const update_service_dto_1 = require("./dto/update-service.dto");
const update_setting_dto_1 = require("./dto/update-setting.dto");
let SystemConfigController = class SystemConfigController {
    constructor(systemConfigService) {
        this.systemConfigService = systemConfigService;
    }
    getDevices() {
        return this.systemConfigService.getDevices();
    }
    getDevice(key) {
        return this.systemConfigService.getDevice(key);
    }
    updateDevice(key, dto) {
        return this.systemConfigService.updateDevice(key, dto);
    }
    getServices() {
        return this.systemConfigService.getServices();
    }
    getService(key) {
        return this.systemConfigService.getService(key);
    }
    updateService(key, dto) {
        return this.systemConfigService.updateService(key, dto);
    }
    getSettings() {
        return this.systemConfigService.getSettings();
    }
    updateSetting(key, dto) {
        return this.systemConfigService.updateSetting(key, dto);
    }
    getHealth() {
        return this.systemConfigService.checkAllHealth();
    }
    checkDeviceHealth(key) {
        return this.systemConfigService.checkDeviceHealth(key);
    }
    checkServiceHealth(key) {
        return this.systemConfigService.checkServiceHealth(key);
    }
};
exports.SystemConfigController = SystemConfigController;
__decorate([
    (0, common_1.Get)('devices'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "getDevices", null);
__decorate([
    (0, common_1.Get)('devices/:key'),
    __param(0, (0, common_1.Param)('key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "getDevice", null);
__decorate([
    (0, common_1.Patch)('devices/:key'),
    __param(0, (0, common_1.Param)('key')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_device_dto_1.UpdateDeviceDto]),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "updateDevice", null);
__decorate([
    (0, common_1.Get)('services'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "getServices", null);
__decorate([
    (0, common_1.Get)('services/:key'),
    __param(0, (0, common_1.Param)('key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "getService", null);
__decorate([
    (0, common_1.Patch)('services/:key'),
    __param(0, (0, common_1.Param)('key')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_service_dto_1.UpdateServiceDto]),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "updateService", null);
__decorate([
    (0, common_1.Get)('settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "getSettings", null);
__decorate([
    (0, common_1.Patch)('settings/:key'),
    __param(0, (0, common_1.Param)('key')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_setting_dto_1.UpdateSettingDto]),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "updateSetting", null);
__decorate([
    (0, common_1.Get)('health'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "getHealth", null);
__decorate([
    (0, common_1.Get)('health/devices/:key'),
    __param(0, (0, common_1.Param)('key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "checkDeviceHealth", null);
__decorate([
    (0, common_1.Get)('health/services/:key'),
    __param(0, (0, common_1.Param)('key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SystemConfigController.prototype, "checkServiceHealth", null);
exports.SystemConfigController = SystemConfigController = __decorate([
    (0, common_1.Controller)('system-config'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.SUPER_ADMIN),
    __metadata("design:paramtypes", [system_config_service_1.SystemConfigService])
], SystemConfigController);
