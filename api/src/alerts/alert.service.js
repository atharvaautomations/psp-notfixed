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
exports.AlertService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const unit_conversion_1 = require("../utils/unit-conversion");
const alert_status_dto_1 = require("./dto/alert-status.dto");
const MIN_STOCK_THRESHOLDS = [15, 10, 5];
const EXPIRY_DAYS_THRESHOLDS = [15, 7, 3, 1];
const DAY_MS = 1000 * 60 * 60 * 24;
function round(value, decimals = 3) {
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
}
function toDisplayUnit(unit) {
    const normalized = (0, unit_conversion_1.normalizeUnit)(unit);
    if (normalized === 'GRAM' || normalized === 'KG')
        return 'KG';
    if (normalized === 'ML' || normalized === 'LITRE')
        return 'LITRE';
    return 'NOS';
}
function toDisplayQuantity(quantity, unit, decimals = 3) {
    const value = Number(quantity);
    if (!Number.isFinite(value))
        return 0;
    const normalized = (0, unit_conversion_1.normalizeUnit)(unit);
    if (normalized === 'GRAM' || normalized === 'ML') {
        return round(value / 1000, decimals);
    }
    return round(value, decimals);
}
function parseUnitFilter(unit) {
    if (!unit)
        return null;
    const raw = unit.trim().toUpperCase();
    if (!raw || raw === 'ALL' || raw === 'ALL UNITS' || raw === 'ALL_UNITS') {
        return null;
    }
    if (raw === 'KG' || raw === 'KGS' || raw === 'GRAM')
        return 'KG';
    if (raw === 'LTR' ||
        raw === 'LITRE' ||
        raw === 'LITRES' ||
        raw === 'L' ||
        raw === 'ML') {
        return 'LITRE';
    }
    if (raw === 'NOS' || raw === 'PCS' || raw === 'PIECES')
        return 'NOS';
    return toDisplayUnit(unit);
}
function formatDate(value) {
    const day = String(value.getDate()).padStart(2, '0');
    const month = String(value.getMonth() + 1).padStart(2, '0');
    return `${day}-${month}-${value.getFullYear()}`;
}
function materialKey(materialName, supplierName, unit) {
    return `${materialName.trim().toLowerCase()}|${supplierName?.trim().toLowerCase() ?? ''}|${unit}`;
}
let AlertService = class AlertService {
    constructor(prisma) {
        this.prisma = prisma;
        // A minimum stock alert is re-armed only after stock recovers above its
        // threshold again, so manually clearing an alert does not immediately
        // re-create it while the stock is still low.
        this.minStockArmed = new Map();
        // Generation runs are serialised so two page loads cannot insert the
        // same alert at the same time.
        this.queue = Promise.resolve();
    }
    enqueue(task) {
        const run = this.queue.then(task, task);
        this.queue = run.catch(() => undefined);
        return run;
    }
    // --------------------------------------------------
    // GENERATE ALERTS - also runs automatically on every fetch
    // --------------------------------------------------
    async generateAlerts(unitFilter) {
        const filter = parseUnitFilter(unitFilter);
        await this.enqueue(async () => {
            const stock = await this.loadStock(filter);
            await this.generateMinStockAlerts(stock);
            await this.generateExpiryAlerts(filter, stock);
        });
        return { message: 'Alerts generated successfully' };
    }
    // --------------------------------------------------
    // STOCK SNAPSHOT - same basis as the inventory dashboard
    // (inward - outward), so alerts match the displayed stock.
    // --------------------------------------------------
    async loadStock(filter) {
        const [inwards, outwards] = await Promise.all([
            this.prisma.inwardEntry.findMany({
                select: {
                    materialName: true,
                    supplierName: true,
                    quantity: true,
                    unit: true,
                },
            }),
            this.prisma.outwardEntry.findMany({
                select: {
                    id: true,
                    materialName: true,
                    supplierName: true,
                    quantity: true,
                    unit: true,
                },
            }),
        ]);
        // Legacy outward rows have no supplier; attribute them through the inward
        // behind their QR codes so supplier-wise stock stays accurate.
        const legacyIds = outwards.filter((o) => !o.supplierName).map((o) => o.id);
        const legacySupplier = new Map();
        if (legacyIds.length > 0) {
            const qrs = await this.prisma.inwardQrCode.findMany({
                where: { outwardId: { in: legacyIds } },
                select: { outwardId: true, inward: { select: { supplierName: true } } },
            });
            for (const qr of qrs) {
                if (qr.outwardId && qr.inward?.supplierName) {
                    legacySupplier.set(qr.outwardId, qr.inward.supplierName);
                }
            }
        }
        const stock = new Map();
        for (const inward of inwards) {
            const unit = toDisplayUnit(inward.unit);
            if (filter && unit !== filter)
                continue;
            const supplierName = inward.supplierName?.trim() || null;
            const key = materialKey(inward.materialName, supplierName, unit);
            const qty = toDisplayQuantity(Number(inward.quantity), inward.unit, 6);
            const existing = stock.get(key);
            if (existing) {
                existing.totalInward += qty;
            }
            else {
                stock.set(key, {
                    materialName: inward.materialName.trim(),
                    supplierName,
                    unit,
                    totalInward: qty,
                    totalOutward: 0,
                });
            }
        }
        for (const outward of outwards) {
            const unit = toDisplayUnit(outward.unit);
            if (filter && unit !== filter)
                continue;
            const supplierName = outward.supplierName?.trim() ||
                legacySupplier.get(outward.id) ||
                null;
            const entry = stock.get(materialKey(outward.materialName, supplierName, unit));
            if (!entry)
                continue;
            entry.totalOutward += toDisplayQuantity(Number(outward.quantity), outward.unit, 6);
        }
        return stock;
    }
    currentStock(entry) {
        return Math.max(0, round(entry.totalInward - entry.totalOutward, 6));
    }
    // --------------------------------------------------
    // MINIMUM STOCK ALERTS (15%, 10%, 5% of inward stock)
    // --------------------------------------------------
    async generateMinStockAlerts(stock) {
        // --- Auto-clear: clear Active MIN_STOCK alerts whose stock recovered ---
        const activeMinStockAlerts = await this.prisma.alert.findMany({
            where: {
                type: alert_status_dto_1.AlertType.MIN_STOCK,
                status: alert_status_dto_1.AlertStatus.ACTIVE,
            },
        });
        // Alerts created before supplier separation have no supplier. They are
        // matched against the combined stock of the material to stay clearable.
        const combined = new Map();
        for (const entry of stock.values()) {
            const key = `${entry.materialName.trim().toLowerCase()}|${entry.unit}`;
            const agg = combined.get(key) ?? { totalInward: 0, totalOutward: 0 };
            agg.totalInward += entry.totalInward;
            agg.totalOutward += entry.totalOutward;
            combined.set(key, agg);
        }
        for (const alert of activeMinStockAlerts) {
            const unit = toDisplayUnit(alert.unit);
            const percent = alert.threshold ?? 0;
            let current;
            let thresholdQty;
            if (alert.supplierName) {
                const entry = stock.get(materialKey(alert.materialName, alert.supplierName, unit));
                if (!entry)
                    continue;
                current = this.currentStock(entry);
                thresholdQty = round((entry.totalInward * percent) / 100, 6);
            }
            else {
                const agg = combined.get(`${alert.materialName.trim().toLowerCase()}|${unit}`);
                if (!agg)
                    continue;
                current = Math.max(0, round(agg.totalInward - agg.totalOutward, 6));
                thresholdQty = round((agg.totalInward * percent) / 100, 6);
            }
            // Stock recovered above the threshold: clear the alert automatically.
            // Only this supplier's alert is cleared, not alerts of other suppliers.
            if (current > thresholdQty) {
                await this.prisma.alert.update({
                    where: { id: alert.id },
                    data: {
                        status: alert_status_dto_1.AlertStatus.CLEARED,
                        clearedAt: new Date(),
                    },
                });
            }
        }
        // --- Generate new alerts ---
        for (const [key, entry] of stock) {
            const { materialName, supplierName, unit, totalInward } = entry;
            if (totalInward <= 0)
                continue;
            const current = this.currentStock(entry);
            for (const threshold of MIN_STOCK_THRESHOLDS) {
                const armKey = `${key}|${threshold}`;
                const thresholdQty = round((totalInward * threshold) / 100, 6);
                const supplierFilter = supplierName
                    ? {
                        supplierName: {
                            equals: supplierName,
                            mode: 'insensitive',
                        },
                    }
                    : { supplierName: null };
                // Stock recovered above the threshold: the next dip is a new event.
                if (current > thresholdQty) {
                    this.minStockArmed.set(armKey, true);
                    continue;
                }
                // Already alerted during this dip and not manually re-armed. Verify
                // the alert still exists before suppressing a re-run.
                if (this.minStockArmed.get(armKey) === false) {
                    const stillExists = await this.prisma.alert.findFirst({
                        where: {
                            materialName: { equals: materialName, mode: 'insensitive' },
                            unit,
                            type: alert_status_dto_1.AlertType.MIN_STOCK,
                            threshold,
                            ...supplierFilter,
                        },
                        select: { id: true },
                    });
                    if (stillExists)
                        continue;
                }
                const existingActive = await this.prisma.alert.findFirst({
                    where: {
                        materialName: { equals: materialName, mode: 'insensitive' },
                        unit,
                        type: alert_status_dto_1.AlertType.MIN_STOCK,
                        threshold,
                        status: alert_status_dto_1.AlertStatus.ACTIVE,
                        ...supplierFilter,
                    },
                });
                if (existingActive) {
                    this.minStockArmed.set(armKey, false);
                    continue;
                }
                if (this.minStockArmed.get(armKey) === undefined) {
                    // First run in this process: honour alerts already handled
                    // (Active or Cleared) for the same material/supplier/threshold.
                    const previous = await this.prisma.alert.findFirst({
                        where: {
                            materialName: { equals: materialName, mode: 'insensitive' },
                            unit,
                            type: alert_status_dto_1.AlertType.MIN_STOCK,
                            threshold,
                            ...supplierFilter,
                        },
                    });
                    if (previous) {
                        this.minStockArmed.set(armKey, false);
                        continue;
                    }
                }
                const supplierLabel = supplierName ? ` from supplier "${supplierName}"` : '';
                await this.prisma.alert.create({
                    data: {
                        title: `Minimum Stock Alert - ${threshold}%`,
                        description: `Material "${materialName}"${supplierLabel} (${unit}) stock is ${round(current)} ${unit}, which is at or below ${threshold}% of inward stock (${thresholdQty} ${unit}).`,
                        type: alert_status_dto_1.AlertType.MIN_STOCK,
                        materialName,
                        supplierName,
                        unit,
                        threshold,
                        status: alert_status_dto_1.AlertStatus.ACTIVE,
                    },
                });
                this.minStockArmed.set(armKey, false);
            }
        }
    }
    // --------------------------------------------------
    // EXPIRY ALERTS (15, 7, 3, 1 days before expiry + expired)
    // --------------------------------------------------
    async generateExpiryAlerts(filter, stock) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const inwards = await this.prisma.inwardEntry.findMany({
            select: {
                materialName: true,
                supplierName: true,
                batchNumber: true,
                expDate: true,
                unit: true,
                quantity: true,
            },
        });
        for (const inward of inwards) {
            if (!inward.expDate)
                continue;
            const unit = toDisplayUnit(inward.unit);
            if (filter && unit !== filter)
                continue;
            const supplierName = inward.supplierName?.trim() || null;
            // Nothing left of this material/supplier/unit to expire.
            const entry = stock.get(materialKey(inward.materialName, supplierName, unit));
            if (!entry || this.currentStock(entry) <= 0)
                continue;
            const expiry = new Date(inward.expDate);
            const expiryDay = new Date(expiry.getFullYear(), expiry.getMonth(), expiry.getDate());
            const daysUntilExpiry = Math.round((expiryDay.getTime() - today.getTime()) / DAY_MS);
            const materialName = inward.materialName.trim();
            const batchNumber = inward.batchNumber?.trim() || null;
            if (daysUntilExpiry < 0) {
                const alreadyAlerted = await this.prisma.alert.findFirst({
                    where: {
                        materialName: { equals: materialName, mode: 'insensitive' },
                        supplierName,
                        unit,
                        type: alert_status_dto_1.AlertType.EXPIRY,
                        threshold: 0,
                        expiryDate: inward.expDate,
                        batchNumber,
                    },
                });
                if (alreadyAlerted)
                    continue;
                await this.prisma.alert.create({
                    data: {
                        title: 'Material Expired',
                        description: `Material "${materialName}"${supplierName ? ` from supplier "${supplierName}"` : ''}${batchNumber ? ` batch ${batchNumber}` : ''} (${unit}) expired on ${formatDate(expiryDay)} and must not be used.`,
                        type: alert_status_dto_1.AlertType.EXPIRY,
                        materialName,
                        supplierName,
                        unit,
                        threshold: 0,
                        batchNumber,
                        expiryDate: inward.expDate,
                        status: alert_status_dto_1.AlertStatus.ACTIVE,
                    },
                });
                continue;
            }
            // Only the tightest interval that has been crossed, so a batch seen
            // for the first time at 2 days does not raise 15/7/3/1 all at once.
            const thresholdDays = [...EXPIRY_DAYS_THRESHOLDS]
                .reverse()
                .find((days) => daysUntilExpiry <= days);
            if (thresholdDays !== undefined) {
                const alreadyAlerted = await this.prisma.alert.findFirst({
                    where: {
                        materialName: { equals: materialName, mode: 'insensitive' },
                        supplierName,
                        unit,
                        type: alert_status_dto_1.AlertType.EXPIRY,
                        threshold: thresholdDays,
                        expiryDate: inward.expDate,
                        batchNumber,
                    },
                });
                if (alreadyAlerted)
                    continue;
                await this.prisma.alert.create({
                    data: {
                        title: `Expiry Alert - ${thresholdDays} Days`,
                        description: `Material "${materialName}"${supplierName ? ` from supplier "${supplierName}"` : ''}${batchNumber ? ` batch ${batchNumber}` : ''} (${unit}) expires on ${formatDate(expiryDay)} - ${daysUntilExpiry === 0 ? 'today' : `${daysUntilExpiry} day(s) left`}.`,
                        type: alert_status_dto_1.AlertType.EXPIRY,
                        materialName,
                        supplierName,
                        unit,
                        threshold: thresholdDays,
                        batchNumber,
                        expiryDate: inward.expDate,
                        status: alert_status_dto_1.AlertStatus.ACTIVE,
                    },
                });
            }
        }
    }
    // --------------------------------------------------
    // GET ALL ALERTS - always synced before reading
    // --------------------------------------------------
    async getAllAlerts() {
        await this.enqueue(async () => {
            const stock = await this.loadStock(null);
            await this.generateMinStockAlerts(stock);
            await this.generateExpiryAlerts(null, stock);
        });
        const alerts = await this.prisma.alert.findMany({
            orderBy: { createdAt: 'desc' },
        });
        // Never show two Active alerts for the same condition.
        const seen = new Set();
        const unique = [];
        for (const alert of alerts) {
            if (alert.status !== alert_status_dto_1.AlertStatus.ACTIVE) {
                unique.push(alert);
                continue;
            }
            const key = `${alert.type}|${alert.materialName.toLowerCase()}|${alert.supplierName?.toLowerCase() ?? ''}|${alert.unit}|${alert.threshold ?? ''}|${alert.expiryDate ? new Date(alert.expiryDate).getTime() : ''}`;
            if (seen.has(key))
                continue;
            seen.add(key);
            unique.push(alert);
        }
        // Active alerts must stay above cleared ones; within each group the
        // newest alert comes first.
        unique.sort((a, b) => {
            const aActive = a.status === alert_status_dto_1.AlertStatus.ACTIVE ? 0 : 1;
            const bActive = b.status === alert_status_dto_1.AlertStatus.ACTIVE ? 0 : 1;
            if (aActive !== bActive)
                return aActive - bActive;
            return (new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });
        return unique;
    }
    // --------------------------------------------------
    // UPDATE ALERT STATUS (manual only)
    // --------------------------------------------------
    async updateAlertStatus(id, status) {
        const alert = await this.prisma.alert.findUnique({
            where: { id },
        });
        if (!alert) {
            throw new common_1.NotFoundException(`Alert ${id} not found`);
        }
        return this.prisma.alert.update({
            where: { id },
            data: {
                status,
                clearedAt: status === alert_status_dto_1.AlertStatus.CLEARED ? new Date() : null,
            },
        });
    }
};
exports.AlertService = AlertService;
exports.AlertService = AlertService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AlertService);
