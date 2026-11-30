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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SchedulingService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const client_1 = require("@prisma/client");
const date_fns_1 = require("date-fns");
let SchedulingService = class SchedulingService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    generateScheduleCode() {
        const now = new Date();
        const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
        const random = Math.random().toString(36).substring(2, 6).toUpperCase();
        return `SCH-${dateStr}-${random}`;
    }
    calculateScheduleStatus(scheduleDate, executionStatus) {
        const today = (0, date_fns_1.startOfDay)(new Date());
        const scheduleDay = (0, date_fns_1.startOfDay)(scheduleDate);
        if (executionStatus === client_1.ExecutionStatus.COMPLETED) {
            return client_1.ScheduleStatus.SUCCESS;
        }
        if ((0, date_fns_1.isAfter)(today, scheduleDay)) {
            return client_1.ScheduleStatus.EXPIRED;
        }
        return client_1.ScheduleStatus.PENDING;
    }
    async createSchedule(dto, createdById) {
        const execution = await this.prisma.execution.findUnique({
            where: { id: dto.executionId },
        });
        if (!execution) {
            throw new common_1.NotFoundException('Execution not found');
        }
        // Prevent creating a schedule for an execution that has already started.
        if (execution.status !== 'PENDING') {
            throw new common_1.BadRequestException(`Cannot create a schedule. Execution "${execution.executionCode}" is already ${execution.status.toLowerCase()}.`);
        }
        const operator = await this.prisma.user.findUnique({
            where: { id: dto.operatorId },
        });
        if (!operator) {
            throw new common_1.NotFoundException('Operator not found');
        }
        if (operator.role !== client_1.UserRole.OPERATOR) {
            throw new common_1.BadRequestException('Selected user is not an operator');
        }
        if (!operator.isActive) {
            throw new common_1.BadRequestException('Selected operator is not active');
        }
        const scheduleDate = new Date(dto.scheduleDate);
        const today = (0, date_fns_1.startOfDay)(new Date());
        const scheduleDay = (0, date_fns_1.startOfDay)(scheduleDate);
        if ((0, date_fns_1.isAfter)(today, scheduleDay)) {
            throw new common_1.BadRequestException('Schedule date cannot be in the past');
        }
        const existingSchedule = await this.prisma.executionSchedule.findFirst({
            where: {
                executionId: dto.executionId,
            },
        });
        if (existingSchedule) {
            throw new common_1.BadRequestException(`Execution "${execution.executionCode}" is already scheduled and cannot be rescheduled.`);
        }
        const scheduleCode = this.generateScheduleCode();
        const schedule = await this.prisma.executionSchedule.create({
            data: {
                scheduleCode,
                executionId: dto.executionId,
                operatorId: dto.operatorId,
                scheduleDate,
                createdById,
            },
            include: {
                execution: {
                    include: {
                        recipe: true,
                    },
                },
                operator: {
                    select: {
                        id: true,
                        name: true,
                        username: true,
                    },
                },
                createdBy: {
                    select: {
                        id: true,
                        name: true,
                        username: true,
                    },
                },
            },
        });
        return this.enrichScheduleWithStatus(schedule);
    }
    async getSchedules(query, userRole, userId) {
        const where = {};
        if (userRole === client_1.UserRole.OPERATOR) {
            where.operatorId = userId;
        }
        else if (query.operatorId) {
            where.operatorId = query.operatorId;
        }
        if (query.status) {
            where.status = query.status;
        }
        if (query.fromDate || query.toDate) {
            where.scheduleDate = {};
            if (query.fromDate) {
                where.scheduleDate.gte = new Date(query.fromDate);
            }
            if (query.toDate) {
                where.scheduleDate.lte = (0, date_fns_1.endOfDay)(new Date(query.toDate));
            }
        }
        const page = query.page ?? 1;
        const limit = query.limit ?? 50;
        const skip = (page - 1) * limit;
        const [schedules, total] = await this.prisma.$transaction([
            this.prisma.executionSchedule.findMany({
                where,
                include: {
                    execution: {
                        include: {
                            recipe: true,
                        },
                    },
                    operator: {
                        select: {
                            id: true,
                            name: true,
                            username: true,
                        },
                    },
                    createdBy: {
                        select: {
                            id: true,
                            name: true,
                            username: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            this.prisma.executionSchedule.count({ where }),
        ]);
        const enrichedSchedules = schedules.map((schedule) => this.enrichScheduleWithStatus(schedule));
        return {
            schedules: enrichedSchedules,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        };
    }
    async getScheduleById(id, userRole, userId) {
        const schedule = await this.prisma.executionSchedule.findUnique({
            where: { id },
            include: {
                execution: {
                    include: {
                        recipe: true,
                        batches: true,
                    },
                },
                operator: {
                    select: {
                        id: true,
                        name: true,
                        username: true,
                    },
                },
                createdBy: {
                    select: {
                        id: true,
                        name: true,
                        username: true,
                    },
                },
            },
        });
        if (!schedule) {
            throw new common_1.NotFoundException('Schedule not found');
        }
        if (userRole === client_1.UserRole.OPERATOR && schedule.operatorId !== userId) {
            throw new common_1.ForbiddenException('Access denied');
        }
        return this.enrichScheduleWithStatus(schedule);
    }
    async getOperatorSchedules(userId, query) {
        return this.getSchedules(query, client_1.UserRole.OPERATOR, userId);
    }
    async getAvailableExecutions() {
        const executions = await this.prisma.execution.findMany({
            where: {
                status: {
                    in: [client_1.ExecutionStatus.PENDING, client_1.ExecutionStatus.RUNNING],
                },
                schedules: {
                    none: {},
                },
            },
            include: {
                recipe: true,
            },
            orderBy: { createdAt: 'desc' },
        });
        return executions.map((execution) => ({
            id: execution.id,
            executionCode: execution.executionCode,
            recipeName: execution.recipeName,
            recipeVersion: execution.recipeVersion,
            totalBatches: execution.totalBatches,
            status: execution.status,
        }));
    }
    async getAvailableOperators() {
        const operators = await this.prisma.user.findMany({
            where: {
                role: client_1.UserRole.OPERATOR,
                isActive: true,
            },
            select: {
                id: true,
                name: true,
                username: true,
            },
            orderBy: { name: 'asc' },
        });
        return operators;
    }
    enrichScheduleWithStatus(schedule) {
        const calculatedStatus = this.calculateScheduleStatus(schedule.scheduleDate, schedule.execution.status);
        return {
            ...schedule,
            status: calculatedStatus,
            executionCode: schedule.execution?.executionCode ?? '',
            recipeName: schedule.execution?.recipe?.name ?? '',
            recipeVersion: schedule.execution?.recipe?.version ?? 0,
            operatorName: schedule.operator?.name ?? '',
            createdByName: schedule.createdBy?.name ?? '',
        };
    }
    async refreshScheduleStatuses() {
        const schedules = await this.prisma.executionSchedule.findMany({
            include: {
                execution: true,
            },
        });
        for (const schedule of schedules) {
            const newStatus = this.calculateScheduleStatus(schedule.scheduleDate, schedule.execution.status);
            if (schedule.status !== newStatus) {
                await this.prisma.executionSchedule.update({
                    where: { id: schedule.id },
                    data: { status: newStatus },
                });
            }
        }
        return { updated: schedules.length };
    }
};
exports.SchedulingService = SchedulingService;
exports.SchedulingService = SchedulingService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SchedulingService);
