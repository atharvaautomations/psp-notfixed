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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActivityLogService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const exceljs_1 = __importDefault(require("exceljs"));
const pdfkit_1 = __importDefault(require("pdfkit"));
const stream_1 = require("stream");
let ActivityLogService = class ActivityLogService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async log(data) {
        return this.prisma.activityLog.create({
            data: {
                moduleType: data.moduleType,
                activityType: data.activityType,
                referenceId: data.referenceId ?? null,
                bagNumber: data.bagNumber ?? null,
                qrId: data.qrId ?? null,
                grnNumber: data.grnNumber ?? null,
                binNumber: data.binNumber ?? null,
                userId: data.userId ?? null,
                username: data.username ?? null,
                status: data.status ?? 'Success',
                errorMessage: data.errorMessage ?? null,
                metadata: data.metadata ?? null,
            },
        });
    }
    async list(filters) {
        const where = {};
        if (filters?.moduleType) {
            where.moduleType = filters.moduleType;
        }
        if (filters?.activityType) {
            where.activityType = filters.activityType;
        }
        if (filters?.userId) {
            where.userId = filters.userId;
        }
        if (filters?.status) {
            where.status = filters.status;
        }
        if (filters?.search) {
            where.OR = [
                { referenceId: { contains: filters.search, mode: 'insensitive' } },
                { qrId: { contains: filters.search, mode: 'insensitive' } },
                { grnNumber: { contains: filters.search, mode: 'insensitive' } },
                { username: { contains: filters.search, mode: 'insensitive' } },
                { errorMessage: { contains: filters.search, mode: 'insensitive' } },
            ];
        }
        if (filters?.fromDate || filters?.toDate) {
            where.createdAt = {};
            if (filters.fromDate) {
                where.createdAt.gte = new Date(filters.fromDate);
            }
            if (filters.toDate) {
                const toDate = new Date(filters.toDate);
                toDate.setHours(23, 59, 59, 999);
                where.createdAt.lte = toDate;
            }
        }
        const page = filters?.page ?? 1;
        const limit = filters?.limit ?? 50;
        const skip = (page - 1) * limit;
        const [logs, total] = await this.prisma.$transaction([
            this.prisma.activityLog.findMany({
                where,
                orderBy: { createdAt: filters?.sort === 'asc' ? 'asc' : 'desc' },
                skip,
                take: limit,
            }),
            this.prisma.activityLog.count({ where }),
        ]);
        return { logs, total, page, limit, totalPages: Math.ceil(total / limit) };
    }
    async export(filters) {
        const where = {};
        if (filters?.moduleType) {
            where.moduleType = filters.moduleType;
        }
        if (filters?.activityType) {
            where.activityType = filters.activityType;
        }
        if (filters?.userId) {
            where.userId = filters.userId;
        }
        if (filters?.status) {
            where.status = filters.status;
        }
        if (filters?.search) {
            where.OR = [
                { referenceId: { contains: filters.search, mode: 'insensitive' } },
                { qrId: { contains: filters.search, mode: 'insensitive' } },
                { grnNumber: { contains: filters.search, mode: 'insensitive' } },
                { username: { contains: filters.search, mode: 'insensitive' } },
                { errorMessage: { contains: filters.search, mode: 'insensitive' } },
            ];
        }
        if (filters?.fromDate || filters?.toDate) {
            where.createdAt = {};
            if (filters.fromDate) {
                where.createdAt.gte = new Date(filters.fromDate);
            }
            if (filters.toDate) {
                const toDate = new Date(filters.toDate);
                toDate.setHours(23, 59, 59, 999);
                where.createdAt.lte = toDate;
            }
        }
        const logs = await this.prisma.activityLog.findMany({
            where,
            orderBy: { createdAt: filters?.sort === 'asc' ? 'asc' : 'desc' },
        });
        const format = filters?.format ?? 'excel';
        if (format === 'pdf') {
            return this.generatePDF(logs);
        }
        return this.generateExcel(logs);
    }
    async generateExcel(logs) {
        const workbook = new exceljs_1.default.Workbook();
        const worksheet = workbook.addWorksheet('Activity Log');
        worksheet.columns = [
            { header: 'Date & Time', key: 'createdAt', width: 22 },
            { header: 'Module', key: 'moduleType', width: 18 },
            { header: 'Activity', key: 'activityType', width: 25 },
            { header: 'Reference ID', key: 'referenceId', width: 20 },
            { header: 'Bag No.', key: 'bagNumber', width: 12 },
            { header: 'QR ID', key: 'qrId', width: 25 },
            { header: 'GRN No.', key: 'grnNumber', width: 20 },
            { header: 'Bin No.', key: 'binNumber', width: 12 },
            { header: 'Performed By', key: 'username', width: 20 },
            { header: 'Status', key: 'status', width: 12 },
            { header: 'Error Details', key: 'errorMessage', width: 30 },
        ];
        worksheet.getRow(1).font = { bold: true };
        worksheet.getRow(1).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF4472C4' },
        };
        worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        for (const log of logs) {
            worksheet.addRow({
                createdAt: log.createdAt ? new Date(log.createdAt).toLocaleString() : '',
                moduleType: log.moduleType,
                activityType: log.activityType.replace(/_/g, ' '),
                referenceId: log.referenceId ?? '',
                bagNumber: log.bagNumber ?? '',
                qrId: log.qrId ?? '',
                grnNumber: log.grnNumber ?? '',
                binNumber: log.binNumber ?? '',
                username: log.username ?? '',
                status: log.status,
                errorMessage: log.errorMessage ?? '',
            });
        }
        const buffer = await workbook.xlsx.writeBuffer();
        return Buffer.from(buffer);
    }
    async generatePDF(logs) {
        return new Promise((resolve, reject) => {
            const doc = new pdfkit_1.default({ layout: 'landscape', margin: 30 });
            const chunks = [];
            const stream = new stream_1.PassThrough();
            stream.on('data', (chunk) => chunks.push(chunk));
            stream.on('end', () => resolve(Buffer.concat(chunks)));
            stream.on('error', reject);
            doc.pipe(stream);
            // Title
            doc.fontSize(18).font('Helvetica-Bold').text('Activity Log Export', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(10).font('Helvetica').text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
            doc.moveDown(1);
            // Table headers
            const headers = [
                { text: 'Date & Time', width: 110 },
                { text: 'Module', width: 65 },
                { text: 'Activity', width: 100 },
                { text: 'Reference ID', width: 80 },
                { text: 'Bag No.', width: 50 },
                { text: 'QR ID', width: 90 },
                { text: 'GRN No.', width: 70 },
                { text: 'Bin No.', width: 50 },
                { text: 'Performed By', width: 75 },
                { text: 'Status', width: 50 },
            ];
            const startX = doc.page.margins.left;
            let y = doc.y;
            // Draw header row
            doc.fontSize(8).font('Helvetica-Bold');
            let x = startX;
            for (const header of headers) {
                doc.rect(x, y, header.width, 18).fill('#4472C4');
                doc.fillColor('white').text(header.text, x + 2, y + 5, {
                    width: header.width - 4,
                    height: 18,
                    ellipsis: true,
                });
                x += header.width;
            }
            doc.fillColor('black');
            y += 18;
            // Draw data rows
            doc.fontSize(7).font('Helvetica');
            for (const log of logs) {
                if (y > doc.page.height - doc.page.margins.bottom - 20) {
                    doc.addPage();
                    y = doc.page.margins.top;
                    // Redraw headers on new page
                    doc.fontSize(8).font('Helvetica-Bold');
                    x = startX;
                    for (const header of headers) {
                        doc.rect(x, y, header.width, 18).fill('#4472C4');
                        doc.fillColor('white').text(header.text, x + 2, y + 5, {
                            width: header.width - 4,
                            height: 18,
                            ellipsis: true,
                        });
                        x += header.width;
                    }
                    doc.fillColor('black');
                    y += 18;
                    doc.fontSize(7).font('Helvetica');
                }
                const rowData = [
                    log.createdAt ? new Date(log.createdAt).toLocaleString() : '',
                    log.moduleType,
                    log.activityType.replace(/_/g, ' '),
                    log.referenceId ?? '',
                    log.bagNumber?.toString() ?? '',
                    log.qrId ?? '',
                    log.grnNumber ?? '',
                    log.binNumber?.toString() ?? '',
                    log.username ?? '',
                    log.status,
                ];
                x = startX;
                const rowHeight = 16;
                for (let i = 0; i < headers.length; i++) {
                    const cellText = rowData[i] ?? '';
                    doc.rect(x, y, headers[i].width, rowHeight).stroke('#E0E0E0');
                    doc.text(cellText, x + 2, y + 4, {
                        width: headers[i].width - 4,
                        height: rowHeight,
                        ellipsis: true,
                    });
                    x += headers[i].width;
                }
                y += rowHeight;
            }
            doc.end();
        });
    }
};
exports.ActivityLogService = ActivityLogService;
exports.ActivityLogService = ActivityLogService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ActivityLogService);
