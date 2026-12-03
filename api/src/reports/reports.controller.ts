import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { UserRole } from '@prisma/client';

import { ReportsService } from './reports.service';
import { ExportService } from '../export/export.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  UserRole.STORES,
  UserRole.RUBBER_TECHNOLOGIST,
  UserRole.OPERATOR,
  UserRole.QUALITY_CONTROL,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN
)
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly exportService: ExportService
  ) {}

  @Get()
  findAll() {
    return this.reportsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reportsService.findOne(id);
  }

  @Post()
  create(
    @Body()
    body: {
      title: string;
      reportType: string;
      generatedBy: string;
      format: string;
      fileName?: string;
      payload: unknown;
    }
  ) {
    return this.reportsService.create({
      title: body.title,
      reportType: body.reportType,
      generatedBy: body.generatedBy,
      format: body.format === 'pdf' ? 'pdf' : 'excel',
      fileName: body.fileName,
      payload: body.payload,
    });
  }

  @Post('qc-traceability')
  async qcTraceability(
    @Body()
    body: { qrId: string; generatedBy?: string },
    @Res({ passthrough: true }) res: Response
  ) {
    const report = await this.reportsService.buildQcTraceabilityReport(body.qrId);
    const buffer = await this.exportService.render(report, 'pdf');
    const filename = this.exportService.buildFilename(
      report.fileName || report.title,
      'pdf'
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));

    // Best-effort history entry; never block the download.
    try {
      await this.reportsService.create({
        title: report.title,
        reportType: 'QC Report',
        generatedBy: body.generatedBy || 'QC User',
        format: 'pdf',
        fileName: report.fileName,
        payload: report,
      });
    } catch {
      // ignore history persistence failures
    }

    res.send(buffer);
  }
}