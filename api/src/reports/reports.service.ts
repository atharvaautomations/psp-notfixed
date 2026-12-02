import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateGeneratedReportInput {
  title: string;
  reportType: string;
  generatedBy: string;
  format: string;
  fileName?: string;
  payload: unknown;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateGeneratedReportInput) {
    return this.prisma.generatedReport.create({
      data: {
        title: input.title,
        reportType: input.reportType,
        generatedBy: input.generatedBy,
        format: input.format,
        fileName: input.fileName ?? null,
        status: 'GENERATED',
        payload: input.payload as object,
      },
      select: {
        id: true,
        title: true,
        reportType: true,
        generatedBy: true,
        status: true,
        format: true,
        fileName: true,
        createdAt: true,
      },
    });
  }

  findAll() {
    return this.prisma.generatedReport.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        reportType: true,
        generatedBy: true,
        status: true,
        format: true,
        fileName: true,
        createdAt: true,
      },
    });
  }

  findOne(id: number) {
    return this.prisma.generatedReport.findUnique({ where: { id } });
  }
}