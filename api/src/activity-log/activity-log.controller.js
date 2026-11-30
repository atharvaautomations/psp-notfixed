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
exports.ActivityLogController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const activity_log_service_1 = require("./activity-log.service");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
let ActivityLogController = class ActivityLogController {
    constructor(activityLogService) {
        this.activityLogService = activityLogService;
    }
    async list(moduleType, activityType, userId, status, search, fromDate, toDate, sort, page, limit) {
        return this.activityLogService.list({
            moduleType,
            activityType,
            userId: userId ? Number(userId) : undefined,
            status,
            search,
            fromDate,
            toDate,
            sort,
            page,
            limit,
        });
    }
    async export(res, moduleType, activityType, userId, status, search, fromDate, toDate, sort, format) {
        const buffer = await this.activityLogService.export({
            moduleType,
            activityType,
            userId: userId ? Number(userId) : undefined,
            status,
            search,
            fromDate,
            toDate,
            sort,
            format: format ?? 'excel',
        });
        const filename = `history-export.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
        const contentType = format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    }
};
exports.ActivityLogController = ActivityLogController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('moduleType')),
    __param(1, (0, common_1.Query)('activityType')),
    __param(2, (0, common_1.Query)('userId')),
    __param(3, (0, common_1.Query)('status')),
    __param(4, (0, common_1.Query)('search')),
    __param(5, (0, common_1.Query)('fromDate')),
    __param(6, (0, common_1.Query)('toDate')),
    __param(7, (0, common_1.Query)('sort')),
    __param(8, (0, common_1.Query)('page', new common_1.ParseIntPipe({ optional: true }))),
    __param(9, (0, common_1.Query)('limit', new common_1.ParseIntPipe({ optional: true }))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String, String, Number, Number]),
    __metadata("design:returntype", Promise)
], ActivityLogController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('export'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Res)({ passthrough: true })),
    __param(1, (0, common_1.Query)('moduleType')),
    __param(2, (0, common_1.Query)('activityType')),
    __param(3, (0, common_1.Query)('userId')),
    __param(4, (0, common_1.Query)('status')),
    __param(5, (0, common_1.Query)('search')),
    __param(6, (0, common_1.Query)('fromDate')),
    __param(7, (0, common_1.Query)('toDate')),
    __param(8, (0, common_1.Query)('sort')),
    __param(9, (0, common_1.Query)('format')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], ActivityLogController.prototype, "export", null);
exports.ActivityLogController = ActivityLogController = __decorate([
    (0, common_1.Controller)('activity-log'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.QUALITY_CONTROL, client_1.UserRole.SUPER_ADMIN),
    __metadata("design:paramtypes", [activity_log_service_1.ActivityLogService])
], ActivityLogController);
