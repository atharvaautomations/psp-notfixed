import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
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

  @Get('executions')
  async completedExecutions() {
    return this.reportsService.getCompletedExecutions();
  }

  @Get(':id/download')
  async download(
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) res: Response
  ) {
    const report = await this.reportsService.findOneFull(id);
    if (!report) {
      throw new NotFoundException('Report not found.');
    }

    const payload = report.payload as any;
    const buffer = await this.exportService.render(payload, 'pdf');
    const filename = this.exportService.buildFilename(
      report.fileName || report.title,
      'pdf'
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));

    res.send(buffer);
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

  @Get('execution/batches')
  async executionBatches(@Query('executionCode') executionCode: string) {
    return this.reportsService.getExecutionBatches(executionCode);
  }

  @Get('execution/batch')
  async executionBatchDetails(
    @Query('executionCode') executionCode: string,
    @Query('batchNumber') batchNumber: string
  ) {
    return this.reportsService.getBatchReportDetails(
      executionCode,
      Number(batchNumber)
    );
  }

  @Post('execution-traceability')
  async executionTraceability(
    @Body()
    body: {
      executionCode: string;
      generatedBy?: string;
      reportScope: 'all' | 'batch';
      batchNumber?: number;
      batchParameters?: Array<{
        table?: string;
        parameter?: string;
        setValue?: string;
        actualValue?: string;
        status?: string;
      }>;
    },
    @Res({ passthrough: true }) res: Response
  ) {
    const report = await this.reportsService.buildExecutionTraceabilityReport(
      body.executionCode,
      body.reportScope,
      body.batchNumber,
      body.batchParameters
    );
    const buffer = await this.exportService.render(report, 'pdf');
    const filename = this.exportService.buildFilename(
      report.fileName || report.title,
      'pdf'
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));

    try {
      await this.reportsService.create({
        title: report.title,
        reportType:
          body.reportScope === 'batch' ? 'Batch Report' : 'Execution Report',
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