import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { NotificationService } from './notification.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { NotificationType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

/** Admins monitor every notification, other roles only their own. */
function seesAllNotifications(user: any): boolean {
  return (
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'ADMIN'
  );
}

function parseBoolean(value?: string): boolean | undefined {
  if (value === 'true' || value === '1') {
    return true;
  }

  if (value === 'false' || value === '0') {
    return false;
  }

  return undefined;
}

function parsePositiveInt(
  value: string | undefined,
  fallback: number,
  max: number
) {
  const parsed = Number.parseInt(value ?? '', 10);

  if (Number.isNaN(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, max);
}

function parseDate(value?: string): Date | undefined {
  if (!value) {
    return undefined;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Post()
  async create(@Body() dto: CreateNotificationDto) {
    return this.notificationService.create(dto);
  }

  @Get()
  async findAll(
    @Req() req: any,
    @Query('isRead') isRead?: string,
    @Query('type') type?: string,
    @Query('module') module?: string,
    @Query('severity') severity?: string,
    @Query('search') search?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    const typeFilter =
      type && Object.values(NotificationType).includes(type as NotificationType)
        ? (type as NotificationType)
        : undefined;

    return this.notificationService.findAll({
      userId: req.user?.id ?? undefined,
      includeAll: seesAllNotifications(req.user),
      isRead: parseBoolean(isRead),
      type: typeFilter,
      module: module?.trim() || undefined,
      severity: severity?.trim() || undefined,
      search: search?.trim() || undefined,
      fromDate: parseDate(fromDate),
      toDate: parseDate(toDate),
      sort: sort === 'asc' ? 'asc' : 'desc',
      page: parsePositiveInt(page, 1, Number.MAX_SAFE_INTEGER),
      limit: parsePositiveInt(limit, 20, 200),
    });
  }

  @Get('stats')
  async getStats(@Req() req: any) {
    return this.notificationService.getStats(
      req.user?.id ?? undefined,
      seesAllNotifications(req.user)
    );
  }

  @Get('filter-options')
  async getFilterOptions(@Req() req: any) {
    return this.notificationService.getFilterOptions(
      req.user?.id ?? undefined,
      seesAllNotifications(req.user)
    );
  }

  @Get('unread')
  async findUnread(@Req() req: any) {
    const userId = req.user?.id;
    return this.notificationService.findUnread(
      userId,
      seesAllNotifications(req.user)
    );
  }

  @Get('recent')
  async findRecent(@Req() req: any) {
    const userId = req.user?.id;
    return this.notificationService.findRecent(
      userId,
      seesAllNotifications(req.user)
    );
  }

  @Get('count')
  async getCount(@Req() req: any) {
    const userId = req.user?.id;
    const count = await this.notificationService.getUnreadCount(
      userId,
      seesAllNotifications(req.user)
    );
    return { count };
  }

  @Patch(':id/read')
  async markAsRead(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    const userId = req.user?.id;
    try {
      return await this.notificationService.markAsRead(
        id,
        userId,
        seesAllNotifications(req.user)
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'Notification not found or access denied'
      ) {
        throw new NotFoundException('Notification not found or access denied');
      }
      throw error;
    }
  }

  @Patch(':id/unread')
  async markAsUnread(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    try {
      return await this.notificationService.markAsUnread(
        id,
        req.user?.id,
        seesAllNotifications(req.user)
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'Notification not found or access denied'
      ) {
        throw new NotFoundException('Notification not found or access denied');
      }
      throw error;
    }
  }

  @Post('read-all')
  async markAllAsRead(@Req() req: any) {
    const userId = req.user?.id;
    return this.notificationService.markAllAsRead(
      userId,
      seesAllNotifications(req.user)
    );
  }

  /** Clear every read notification in the caller's scope. */
  @Delete('read')
  async removeRead(@Req() req: any) {
    return this.notificationService.removeRead(
      req.user?.id,
      seesAllNotifications(req.user)
    );
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    try {
      return await this.notificationService.remove(
        id,
        req.user?.id,
        seesAllNotifications(req.user)
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'Notification not found or access denied'
      ) {
        throw new NotFoundException('Notification not found or access denied');
      }
      throw error;
    }
  }
}
