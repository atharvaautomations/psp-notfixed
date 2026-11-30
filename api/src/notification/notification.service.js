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
var NotificationService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const client_1 = require("@prisma/client");
let NotificationService = NotificationService_1 = class NotificationService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(NotificationService_1.name);
    }
    async create(data) {
        try {
            return await this.prisma.notification.create({
                data: {
                    title: data.title,
                    message: data.message,
                    type: data.type,
                    userId: data.userId ?? null,
                    module: data.module ?? null,
                    action: data.action ?? null,
                    severity: data.severity ?? 'INFO',
                    referenceId: data.referenceId ?? null,
                    activityLogId: data.activityLogId ?? null,
                    metadata: data.metadata ?? client_1.Prisma.JsonNull,
                    navigationRoute: data.navigationRoute ?? null,
                },
            });
        }
        catch (error) {
            this.logger.error('Failed to create notification', error);
        }
    }
    async createForUsers(data, userIds) {
        if (userIds.length === 0)
            return;
        await Promise.all(userIds.map((userId) => this.prisma.notification.create({
            data: {
                title: data.title,
                message: data.message,
                type: data.type,
                userId,
                module: data.module ?? null,
                action: data.action ?? null,
                severity: data.severity ?? 'INFO',
                referenceId: data.referenceId ?? null,
                activityLogId: data.activityLogId ?? null,
                metadata: data.metadata ?? client_1.Prisma.JsonNull,
                navigationRoute: data.navigationRoute ?? null,
            },
        })));
    }
    async findAll(options = {}) {
        const { userId, isRead, type, module, severity, search, fromDate, toDate, sort = 'desc', page = 1, limit = 50 } = options;
        const where = {};
        if (userId) {
            where.userId = userId;
        }
        if (isRead !== undefined) {
            where.isRead = isRead;
        }
        if (type) {
            where.type = type;
        }
        if (module) {
            where.module = module;
        }
        if (severity) {
            where.severity = severity;
        }
        if (search) {
            where.OR = [
                { title: { contains: search, mode: 'insensitive' } },
                { message: { contains: search, mode: 'insensitive' } },
                { module: { contains: search, mode: 'insensitive' } },
                { referenceId: { contains: search, mode: 'insensitive' } },
                { action: { contains: search, mode: 'insensitive' } },
            ];
        }
        if (fromDate || toDate) {
            where.createdAt = {};
            if (fromDate) {
                where.createdAt.gte = fromDate;
            }
            if (toDate) {
                const to = new Date(toDate);
                to.setHours(23, 59, 59, 999);
                where.createdAt.lte = to;
            }
        }
        const skip = (page - 1) * limit;
        const [notifications, total] = await this.prisma.$transaction([
            this.prisma.notification.findMany({
                where,
                include: {
                    user: {
                        select: {
                            id: true,
                            username: true,
                            name: true,
                        },
                    },
                },
                orderBy: {
                    createdAt: sort,
                },
                skip,
                take: limit,
            }),
            this.prisma.notification.count({ where }),
        ]);
        return { notifications, total, page, limit, totalPages: Math.ceil(total / limit) };
    }
    async findUnread(userId) {
        const where = {
            isRead: false,
        };
        if (userId) {
            where.userId = userId;
        }
        return this.prisma.notification.findMany({
            where,
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        name: true,
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
        });
    }
    async findRecent(userId, limit = 4) {
        const where = {
            isRead: false,
        };
        if (userId) {
            where.userId = userId;
        }
        return this.prisma.notification.findMany({
            where,
            take: limit,
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        name: true,
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
        });
    }
    async markAsRead(id, userId) {
        const where = { id };
        if (userId) {
            where.userId = userId;
        }
        const notification = await this.prisma.notification.findUnique({ where });
        if (!notification) {
            throw new Error('Notification not found or access denied');
        }
        return this.prisma.notification.update({
            where,
            data: {
                isRead: true,
                readAt: new Date(),
            },
        });
    }
    async markAllAsRead(userId) {
        const where = {
            isRead: false,
        };
        if (userId) {
            where.userId = userId;
        }
        const result = await this.prisma.notification.updateMany({
            where,
            data: {
                isRead: true,
                readAt: new Date(),
            },
        });
        return { count: result.count };
    }
    async getUnreadCount(userId) {
        const where = {
            isRead: false,
        };
        if (userId) {
            where.userId = userId;
        }
        return this.prisma.notification.count({ where });
    }
};
exports.NotificationService = NotificationService;
exports.NotificationService = NotificationService = NotificationService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], NotificationService);
