import {
  Body,
  Controller,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { UserRole } from '@prisma/client';

import { ExportService } from './export.service';
import type { ReportPayload } from './export.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('export')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  UserRole.STORES,
  UserRole.RUBBER_TECHNOLOGIST,
  UserRole.OPERATOR,
  UserRole.QUALITY_CONTROL,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN
)
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  @Post('report')
  @HttpCode(200)
  async report(
    @Body() body: ReportPayload,
    @Res({ passthrough: true }) res: Response
  ) {
    const format = body.format === 'pdf' ? 'pdf' : 'excel';
    const buffer = await this.exportService.render(body, format);
    const filename = this.exportService.buildFilename(
      body.fileName || body.title,
      format
    );

    res.setHeader(
      'Content-Type',
      format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }
}
