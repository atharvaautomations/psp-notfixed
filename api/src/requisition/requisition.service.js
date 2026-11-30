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
exports.RequisitionService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const activity_log_service_1 = require("../activity-log/activity-log.service");
const notification_service_1 = require("../notification/notification.service");
const normalize_1 = require("../common/utils/normalize");
const unit_conversion_1 = require("../utils/unit-conversion");
const outward_service_1 = require("../outward/outward.service");
let RequisitionService = class RequisitionService {
    constructor(prisma, activityLog, notificationService, outwardService) {
        this.prisma = prisma;
        this.activityLog = activityLog;
        this.notificationService = notificationService;
        this.outwardService = outwardService;
    }
    generateRequisitionNumber() {
        const date = new Date();
        const yyyy = date.getFullYear().toString().slice(-2);
        const mm = (date.getMonth() + 1).toString().padStart(2, '0');
        const dd = date.getDate().toString().padStart(2, '0');
        const hh = date.getHours().toString().padStart(2, '0');
        const mi = date.getMinutes().toString().padStart(2, '0');
        return `REQ-${yyyy}${mm}${dd}-${hh}${mi}`;
    }
    async create(dto, userInfo) {
        const requisitionNumber = this.generateRequisitionNumber();
        try {
            // Normalize unit
            const normalizedUnit = (0, unit_conversion_1.normalizeUnit)(dto.unit);
            // Calculate requiredQuantity from bags × weightPerBag if bags provided
            let requiredQuantity = dto.requiredQuantity;
            let baseQuantity;
            let baseUnit;
            if (dto.numberOfBags && dto.weightPerBag) {
                // Auto-calculate: bags × weightPerBag
                requiredQuantity = dto.numberOfBags * dto.weightPerBag;
                baseQuantity = (0, unit_conversion_1.convertToBaseUnit)(requiredQuantity, normalizedUnit);
                baseUnit = (0, unit_conversion_1.getBaseUnit)(normalizedUnit);
            }
            else {
                baseQuantity = (0, unit_conversion_1.convertToBaseUnit)(requiredQuantity, normalizedUnit);
                baseUnit = (0, unit_conversion_1.getBaseUnit)(normalizedUnit);
            }
            const requisition = await this.prisma.requisition.create({
                data: {
                    requisitionNumber,
                    materialName: dto.materialName,
                    materialNumber: dto.materialNumber || null,
                    supplierName: dto.supplierName,
                    batchNumber: dto.batchNumber || null,
                    requiredQuantity,
                    unit: normalizedUnit,
                    baseQuantity,
                    baseUnit,
                    numberOfBags: dto.numberOfBags || null,
                    weightPerBag: dto.weightPerBag || null,
                    sourceInwardId: dto.sourceInwardId || null,
                    requestedBy: userInfo.username,
                    status: 'Pending',
                    notes: dto.notes || null,
                },
            });
            // Record activity log
            await this.activityLog.log({
                moduleType: 'requisition',
                activityType: 'entry_creation',
                referenceId: requisition.id.toString(),
                userId: userInfo.userId,
                username: userInfo.username,
                status: 'Success',
                metadata: {
                    materialName: requisition.materialName,
                    supplierName: requisition.supplierName,
                    requiredQuantity,
                    unit: normalizedUnit,
                    numberOfBags: dto.numberOfBags,
                    weightPerBag: dto.weightPerBag,
                    sourceInwardId: dto.sourceInwardId,
                },
            });
            // Create notification
            await this.notificationService.create({
                title: 'New Requisition Created',
                message: `Requisition ${requisition.requisitionNumber} created for ${requisition.materialName}`,
                type: 'REQUISITION_CREATED',
                userId: userInfo.userId,
                module: 'requisition',
                action: 'entry_creation',
                severity: 'INFO',
                referenceId: requisition.id.toString(),
                metadata: {
                    requisitionNumber: requisition.requisitionNumber,
                    materialName: requisition.materialName,
                    supplierName: requisition.supplierName,
                    requiredQuantity,
                    unit: normalizedUnit,
                },
                navigationRoute: `/requisition`,
            });
            return requisition;
        }
        catch (error) {
            throw new common_1.BadRequestException(error.message || 'Failed to create requisition');
        }
    }
    async findAll(filters) {
        const where = {};
        if (filters?.search) {
            where.OR = [
                { materialName: { contains: filters.search, mode: 'insensitive' } },
                { requisitionNumber: { contains: filters.search, mode: 'insensitive' } },
                { supplierName: { contains: filters.search, mode: 'insensitive' } },
            ];
        }
        if (filters?.status && filters.status !== 'All') {
            where.status = filters.status;
        }
        return this.prisma.requisition.findMany({
            where,
            orderBy: filters?.sort === 'asc' ? { createdAt: 'asc' } : { createdAt: 'desc' },
        });
    }
    async findOne(id) {
        const requisition = await this.prisma.requisition.findUnique({
            where: { id },
        });
        if (!requisition) {
            throw new common_1.NotFoundException('Requisition not found');
        }
        return requisition;
    }
    async update(id, dto, userInfo) {
        const existing = await this.prisma.requisition.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Requisition not found');
        }
        const updateData = {};
        if (dto.materialName !== undefined) {
            updateData.materialName = (0, normalize_1.canonicalName)((0, normalize_1.normalizeName)(dto.materialName));
        }
        if (dto.materialNumber !== undefined) {
            updateData.materialNumber = dto.materialNumber?.trim() || null;
        }
        if (dto.supplierName !== undefined) {
            updateData.supplierName = (0, normalize_1.canonicalName)((0, normalize_1.normalizeName)(dto.supplierName));
        }
        if (dto.batchNumber !== undefined) {
            updateData.batchNumber = dto.batchNumber?.trim() || null;
        }
        if (dto.requiredQuantity !== undefined) {
            const u = dto.unit ? (0, unit_conversion_1.normalizeUnit)(dto.unit) : existing.unit;
            updateData.requiredQuantity = dto.requiredQuantity;
            updateData.unit = u;
            updateData.baseQuantity = (0, unit_conversion_1.convertToBaseUnit)(dto.requiredQuantity, u);
            updateData.baseUnit = (0, unit_conversion_1.getBaseUnit)(u);
        }
        if (dto.unit !== undefined) {
            const u = (0, unit_conversion_1.normalizeUnit)(dto.unit);
            updateData.unit = u;
            updateData.baseQuantity = (0, unit_conversion_1.convertToBaseUnit)(dto.requiredQuantity ?? existing.requiredQuantity, u);
            updateData.baseUnit = (0, unit_conversion_1.getBaseUnit)(u);
        }
        if (dto.numberOfBags !== undefined) {
            updateData.numberOfBags = dto.numberOfBags;
        }
        if (dto.weightPerBag !== undefined) {
            updateData.weightPerBag = dto.weightPerBag;
        }
        if (dto.sourceInwardId !== undefined) {
            updateData.sourceInwardId = dto.sourceInwardId;
        }
        if (dto.notes !== undefined) {
            updateData.notes = dto.notes?.trim() || null;
        }
        if (dto.status !== undefined) {
            updateData.status = dto.status;
        }
        const updated = await this.prisma.requisition.update({
            where: { id },
            data: updateData,
        });
        await this.activityLog.log({
            moduleType: 'requisition',
            activityType: 'entry_update',
            referenceId: id.toString(),
            userId: userInfo.userId,
            username: userInfo.username,
            status: 'Success',
            metadata: { requisitionId: id, updatedFields: Object.keys(dto) },
        });
        return updated;
    }
    async remove(id, userInfo) {
        const existing = await this.prisma.requisition.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Requisition not found');
        }
        // Cannot delete if linked to an outward
        if (existing.linkedOutwardId) {
            throw new common_1.BadRequestException('Cannot delete a requisition that has an outward linked to it');
        }
        await this.prisma.requisition.delete({
            where: { id },
        });
        await this.activityLog.log({
            moduleType: 'requisition',
            activityType: 'entry_deletion',
            referenceId: id.toString(),
            userId: userInfo.userId,
            username: userInfo.username,
            status: 'Success',
            metadata: { requisitionId: id, materialName: existing.materialName },
        });
        return { message: 'Requisition deleted successfully' };
    }
    async approve(id, userInfo) {
        const existing = await this.prisma.requisition.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Requisition not found');
        }
        if (existing.status !== 'Pending') {
            throw new common_1.BadRequestException('Only pending requisitions can be approved');
        }
        const updated = await this.prisma.requisition.update({
            where: { id },
            data: {
                status: 'Approved',
                approvedBy: userInfo.username,
                approvedAt: new Date(),
            },
        });
        await this.activityLog.log({
            moduleType: 'requisition',
            activityType: 'entry_approval',
            referenceId: id.toString(),
            userId: userInfo.userId,
            username: userInfo.username,
            status: 'Success',
            metadata: { requisitionId: id, approvedBy: userInfo.username },
        });
        // Automatically create outward from approved requisition
        const outward = await this.outwardService.createFromRequisition(id, userInfo);
        return {
            ...updated,
            outward,
            message: 'Requisition approved and outward created successfully',
        };
    }
    async reject(id, userInfo, reason) {
        const existing = await this.prisma.requisition.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Requisition not found');
        }
        if (existing.status !== 'Pending') {
            throw new common_1.BadRequestException('Only pending requisitions can be rejected');
        }
        const updated = await this.prisma.requisition.update({
            where: { id },
            data: {
                status: 'Rejected',
                rejectedBy: userInfo.username,
                rejectedAt: new Date(),
                rejectionReason: reason || null,
            },
        });
        await this.activityLog.log({
            moduleType: 'requisition',
            activityType: 'entry_rejection',
            referenceId: id.toString(),
            userId: userInfo.userId,
            username: userInfo.username,
            status: 'Success',
            metadata: { requisitionId: id, rejectedBy: userInfo.username, reason },
        });
        return updated;
    }
    async fulfill(id, userInfo) {
        const existing = await this.prisma.requisition.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Requisition not found');
        }
        if (existing.status !== 'Approved') {
            throw new common_1.BadRequestException('Only approved requisitions can be fulfilled');
        }
        const updated = await this.prisma.requisition.update({
            where: { id },
            data: {
                status: 'Fulfilled',
                fulfilledBy: userInfo.username,
                fulfilledAt: new Date(),
            },
        });
        await this.activityLog.log({
            moduleType: 'requisition',
            activityType: 'entry_fulfillment',
            referenceId: id.toString(),
            userId: userInfo.userId,
            username: userInfo.username,
            status: 'Success',
            metadata: { requisitionId: id, fulfilledBy: userInfo.username },
        });
        return updated;
    }
    async linkOutward(id, outwardId, userInfo) {
        const existing = await this.prisma.requisition.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Requisition not found');
        }
        if (existing.linkedOutwardId) {
            throw new common_1.BadRequestException('Requisition already linked to an outward');
        }
        const updated = await this.prisma.requisition.update({
            where: { id },
            data: {
                linkedOutwardId: outwardId,
                status: 'Fulfilled',
                fulfilledBy: userInfo.username,
                fulfilledAt: new Date(),
            },
        });
        await this.activityLog.log({
            moduleType: 'requisition',
            activityType: 'entry_fulfilled_via_outward',
            referenceId: id.toString(),
            userId: userInfo.userId,
            username: userInfo.username,
            status: 'Success',
            metadata: { requisitionId: id, linkedOutwardId: outwardId },
        });
        return updated;
    }
};
exports.RequisitionService = RequisitionService;
exports.RequisitionService = RequisitionService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        activity_log_service_1.ActivityLogService,
        notification_service_1.NotificationService,
        outward_service_1.OutwardService])
], RequisitionService);
