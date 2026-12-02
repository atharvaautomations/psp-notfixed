import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationType, Prisma } from '@prisma/client';

interface CreateNotificationData {
  title: string;
  message: string;
  type: NotificationType;
  userId?: number;
  module?: string;
  action?: string;
  severity?: string;
  referenceId?: string;
  activityLogId?: number;
  metadata?: Prisma.JsonValue;
  navigationRoute?: string;
}

interface FindAllOptions {
  userId?: number;
  includeAll?: boolean;
  isRead?: boolean;
  type?: NotificationType;
  module?: string;
  severity?: string;
  search?: string;
  fromDate?: Date;
  toDate?: Date;
  sort?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * A user sees notifications addressed to them plus system-wide ones that
   * have no owner (userId = null).
   */
  private userScope(
    userId?: number,
    includeAll = false
  ): Prisma.NotificationWhereInput[] {
    if (includeAll || !userId) {
      return [];
    }

    return [{ OR: [{ userId }, { userId: null }] }];
  }

  async create(data: CreateNotificationData) {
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
          metadata: data.metadata ?? Prisma.JsonNull,
          navigationRoute: data.navigationRoute ?? null,
        },
      });
    } catch (error) {
      this.logger.error('Failed to create notification', error);
    }
  }

  async createForUsers(
    data: Omit<CreateNotificationData, 'userId'>,
    userIds: number[]
  ): Promise<void> {
    if (userIds.length === 0) return;

    await Promise.all(
      userIds.map((userId) =>
        this.prisma.notification.create({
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
            metadata: data.metadata ?? Prisma.JsonNull,
            navigationRoute: data.navigationRoute ?? null,
          },
        })
      )
    );
  }

  async findAll(options: FindAllOptions = {}) {
    const {
      userId,
      isRead,
      type,
      module,
      severity,
      search,
      fromDate,
      toDate,
      sort = 'desc',
      page = 1,
      limit = 20,
      includeAll = false,
    } = options;

    const where: Prisma.NotificationWhereInput = {};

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
      const createdAt: Prisma.DateTimeFilter = {};

      if (fromDate) {
        createdAt.gte = fromDate;
      }

      if (toDate) {
        const to = new Date(toDate);
        to.setHours(23, 59, 59, 999);
        createdAt.lte = to;
      }

      where.createdAt = createdAt;
    }

    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
    }

    const safePage = Math.max(1, page);
    const safeLimit = Math.max(1, limit);
    const skip = (safePage - 1) * safeLimit;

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
        take: safeLimit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      notifications,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  async getFilterOptions(userId?: number, includeAll = false) {
    const where: Prisma.NotificationWhereInput = {};
    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
    }

    const [modules, types, severities] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        distinct: ['module'],
        select: { module: true },
        orderBy: { module: 'asc' },
      }),
      this.prisma.notification.findMany({
        where,
        distinct: ['type'],
        select: { type: true },
        orderBy: { type: 'asc' },
      }),
      this.prisma.notification.findMany({
        where,
        distinct: ['severity'],
        select: { severity: true },
        orderBy: { severity: 'asc' },
      }),
    ]);

    return {
      modules: modules.map((item) => item.module).filter(Boolean) as string[],
      types: types.map((item) => item.type).filter(Boolean) as string[],
      severities: severities
        .map((item) => item.severity)
        .filter(Boolean) as string[],
    };
  }

  async findUnread(userId?: number, includeAll = false) {
    const where: Prisma.NotificationWhereInput = {
      isRead: false,
    };

    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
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

  async findRecent(userId?: number, includeAll = false, limit = 4) {
    const where: Prisma.NotificationWhereInput = {
      isRead: false,
    };

    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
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

  async markAsRead(id: number, userId?: number, includeAll = false) {
    const where: Prisma.NotificationWhereInput = { id };
    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
    }

    const notification = await this.prisma.notification.findFirst({ where });

    if (!notification) {
      throw new Error('Notification not found or access denied');
    }

    if (notification.isRead) {
      return notification;
    }

    return this.prisma.notification.update({
      where: { id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
  }

  /** Counters for the notification dashboard cards. */
  async getStats(userId?: number, includeAll = false) {
    const where: Prisma.NotificationWhereInput = {};
    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [total, unread, today, grouped] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { ...where, isRead: false } }),
      this.prisma.notification.count({
        where: { ...where, createdAt: { gte: startOfToday } },
      }),
      this.prisma.notification.groupBy({
        by: ['severity'],
        where,
        _count: { _all: true },
      }),
    ]);

    const bySeverity: Record<string, number> = {};

    for (const row of grouped) {
      const key = (row.severity ?? 'INFO').toUpperCase();
      bySeverity[key] = (bySeverity[key] ?? 0) + row._count._all;
    }

    return {
      total,
      unread,
      read: total - unread,
      today,
      critical: (bySeverity.ERROR ?? 0) + (bySeverity.CRITICAL ?? 0),
      bySeverity,
    };
  }

  async markAsUnread(id: number, userId?: number, includeAll = false) {
    const where: Prisma.NotificationWhereInput = { id };
    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
    }

    const notification = await this.prisma.notification.findFirst({ where });

    if (!notification) {
      throw new Error('Notification not found or access denied');
    }

    if (!notification.isRead) {
      return notification;
    }

    return this.prisma.notification.update({
      where: { id },
      data: {
        isRead: false,
        readAt: null,
      },
    });
  }

  async remove(id: number, userId?: number, includeAll = false) {
    const where: Prisma.NotificationWhereInput = { id };
    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
    }

    const notification = await this.prisma.notification.findFirst({ where });

    if (!notification) {
      throw new Error('Notification not found or access denied');
    }

    await this.prisma.notification.delete({ where: { id } });

    return { id, deleted: true };
  }

  /** Clears every read notification the current user is allowed to see. */
  async removeRead(userId?: number, includeAll = false) {
    const where: Prisma.NotificationWhereInput = { isRead: true };
    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
    }

    const result = await this.prisma.notification.deleteMany({ where });

    return { count: result.count };
  }

  async markAllAsRead(userId?: number, includeAll = false) {
    const where: Prisma.NotificationWhereInput = {
      isRead: false,
    };

    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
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

  async getUnreadCount(
    userId?: number,
    includeAll = false
  ): Promise<number> {
    const where: Prisma.NotificationWhereInput = {
      isRead: false,
    };

    const scopes = this.userScope(userId, includeAll);

    if (scopes.length > 0) {
      where.AND = scopes;
    }

    return this.prisma.notification.count({ where });
  }
}
