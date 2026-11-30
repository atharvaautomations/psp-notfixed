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
exports.SchedulingController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const scheduling_service_1 = require("./scheduling.service");
const create_schedule_dto_1 = require("./dto/create-schedule.dto");
const schedule_query_dto_1 = require("./dto/schedule-query.dto");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const current_user_decorator_1 = require("../auth/current-user.decorator");
let SchedulingController = class SchedulingController {
    constructor(schedulingService) {
        this.schedulingService = schedulingService;
    }
    createSchedule(dto, user) {
        return this.schedulingService.createSchedule(dto, user.id);
    }
    getSchedules(query, user) {
        return this.schedulingService.getSchedules(query, user.role, user.id);
    }
    getMySchedules(query, user) {
        return this.schedulingService.getOperatorSchedules(user.id, query);
    }
    getAvailableExecutions() {
        return this.schedulingService.getAvailableExecutions();
    }
    getAvailableOperators() {
        return this.schedulingService.getAvailableOperators();
    }
    getScheduleById(id, user) {
        return this.schedulingService.getScheduleById(id, user.role, user.id);
    }
    refreshStatuses() {
        return this.schedulingService.refreshScheduleStatuses();
    }
};
exports.SchedulingController = SchedulingController;
__decorate([
    (0, common_1.Post)(),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.SUPER_ADMIN),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_schedule_dto_1.CreateScheduleDto, Object]),
    __metadata("design:returntype", void 0)
], SchedulingController.prototype, "createSchedule", null);
__decorate([
    (0, common_1.Get)(),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.OPERATOR, client_1.UserRole.QUALITY_CONTROL, client_1.UserRole.SUPER_ADMIN),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [schedule_query_dto_1.ScheduleQueryDto, Object]),
    __metadata("design:returntype", void 0)
], SchedulingController.prototype, "getSchedules", null);
__decorate([
    (0, common_1.Get)('my-schedules'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.OPERATOR),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [schedule_query_dto_1.ScheduleQueryDto, Object]),
    __metadata("design:returntype", void 0)
], SchedulingController.prototype, "getMySchedules", null);
__decorate([
    (0, common_1.Get)('executions'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.SUPER_ADMIN),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SchedulingController.prototype, "getAvailableExecutions", null);
__decorate([
    (0, common_1.Get)('operators'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.SUPER_ADMIN),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SchedulingController.prototype, "getAvailableOperators", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.STORES, client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.OPERATOR, client_1.UserRole.QUALITY_CONTROL, client_1.UserRole.SUPER_ADMIN),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], SchedulingController.prototype, "getScheduleById", null);
__decorate([
    (0, common_1.Post)('refresh-statuses'),
    (0, roles_decorator_1.Roles)(client_1.UserRole.RUBBER_TECHNOLOGIST, client_1.UserRole.SUPER_ADMIN),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SchedulingController.prototype, "refreshStatuses", null);
exports.SchedulingController = SchedulingController = __decorate([
    (0, common_1.Controller)('scheduling'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [scheduling_service_1.SchedulingService])
], SchedulingController);
