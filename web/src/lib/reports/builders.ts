import type { ExportKpi, ExportReport } from '@/types/export-report';
import {
  DisplayUnit,
  InventoryMaterial,
  InventorySummary,
  InventoryTrendItem,
  TopMaterial,
  UNIT_LABELS,
  parseUnitFilter,
  UnitFilter,
} from '@/hooks/useInventory';
import type { DashboardActivity, DashboardSummary, DashboardTopMaterial, DashboardTrendItem } from '@/hooks/useDashboard';
import type { Alert } from '@/types/alerts';
import type { Inward } from '@/types/inward';
import type { Outward } from '@/types/outward';
import type { RequisitionItem } from '@/types/requisition';

const DISPLAY_UNITS: DisplayUnit[] = ['KG', 'LITRE', 'NOS'];

export interface ListFilters {
  search: string;
  status: string;
  sort: 'asc' | 'desc';
  dateFrom?: string;
  dateTo?: string;
}

function applyDateRange<T extends { createdAt?: string }>(
  rows: T[],
  dateFrom?: string,
  dateTo?: string
): T[] {
  let result = rows;

  if (dateFrom) {
    const from = new Date(dateFrom);
    result = result.filter(
      (row) => row.createdAt && new Date(row.createdAt) >= from
    );
  }

  if (dateTo) {
    const end = new Date(dateTo);
    end.setHours(23, 59, 59, 999);
    result = result.filter(
      (row) => row.createdAt && new Date(row.createdAt) <= end
    );
  }

  return result;
}

export interface DashboardReportInput {
  summary?: DashboardSummary;
  activity: DashboardActivity[];
  trend: DashboardTrendItem[];
  topMaterials: DashboardTopMaterial[];
  alerts: Alert[];
  unitFilter: UnitFilter;
}

export function buildDashboardReport(input: DashboardReportInput): ExportReport {
  const { summary, activity, trend, topMaterials, alerts, unitFilter } = input;
  const kpis: ExportKpi[] = [];
  const unitsToExport: DisplayUnit[] =
    unitFilter === 'All Units' ? DISPLAY_UNITS : [unitFilter];
  const byUnitValues = summary?.byUnit;

  if (byUnitValues) {
    // Kept unit-major so the PDF can lay the three unit metrics out on one row
    // (Inward, Outward, Current Stock) for each measurement unit.
    unitsToExport.forEach((unit) => {
      kpis.push({
        label: `Total Inward (${UNIT_LABELS[unit]})`,
        value: byUnitValues[unit]?.inward ?? 0,
      });
      kpis.push({
        label: `Total Outward (${UNIT_LABELS[unit]})`,
        value: byUnitValues[unit]?.outward ?? 0,
      });
      kpis.push({
        label: `Current Stock (${UNIT_LABELS[unit]})`,
        value: byUnitValues[unit]?.currentStock ?? 0,
      });
    });
  }

  kpis.push({ label: 'Total Materials', value: summary?.totalMaterials ?? 0 });
  kpis.push({ label: 'Materials In Stock', value: summary?.materialsInStock ?? 0 });
  kpis.push({ label: 'Materials Expired', value: summary?.materialsExpired ?? 0 });

  const unitMatches = (value?: string | null) =>
    unitFilter === 'All Units' || parseUnitFilter(value) === unitFilter;

  const reportActivity = activity
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5)
    .filter((item) => unitMatches(item.unit));

  const reportAlerts = alerts
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 10)
    .filter((alert) => unitMatches(alert.unit));

  return {
    title: 'Dashboard Report',
    subtitle: 'Rubber MES Production System',
    fileName: 'dashboard-report',
    filters: [
      `Unit: ${unitFilter === 'All Units' ? 'All Units' : UNIT_LABELS[unitFilter]}`,
    ],
    kpis,
    charts: [
      {
        type: 'bar',
        title: 'Inward vs Outward Trend',
        note: 'Monthly movement totals',
        categories: trend.map((item) => item.month),
        series: [
          {
            name: 'Inward',
            color: '#2563eb',
            values: trend.map((item) => item.inward ?? 0),
          },
          {
            name: 'Outward',
            color: '#f97316',
            values: trend.map((item) => item.outward ?? 0),
          },
        ],
      },
      unitFilter === 'All Units'
        ? {
            type: 'pie',
            title: 'Current Stock by Unit',
            note: 'Stock split across measurement units',
            data: DISPLAY_UNITS.map((unit) => ({
              label: UNIT_LABELS[unit],
              value: byUnitValues?.[unit]?.currentStock ?? 0,
            })),
          }
        : {
            type: 'pie',
            title: `Top Materials by Stock (${UNIT_LABELS[unitFilter]})`,
            note: 'Highest stock holding materials',
            data: topMaterials.slice(0, 8).map((mat) => ({
              label: mat.materialName,
              value: mat.quantity ?? 0,
            })),
          },
    ],
    tables: [
      {
        title: 'Recent Activity',
        note: 'Latest material movements',
        columns: [
          { header: 'Date', key: 'date', width: 1.1 },
          { header: 'Type', key: 'type', width: 0.8 },
          { header: 'Material', key: 'materialName', width: 1.6 },
          { header: 'Supplier', key: 'partyName', width: 1.4 },
          { header: 'Quantity', key: 'quantity', width: 0.9, align: 'right' },
          { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
          { header: 'Status', key: 'status', width: 0.9 },
        ],
        rows: reportActivity.map((item) => ({
          date: new Date(item.date).toLocaleString(),
          type: item.type === 'inward' ? 'Inward' : 'Outward',
          materialName: item.materialName,
          partyName: item.partyName,
          quantity: item.quantity,
          unit: item.unit,
          status: item.status,
        })),
      },
      {
        title: 'Top Materials by Stock',
        columns: [
          { header: 'Rank', key: 'rank', width: 0.6, align: 'center' },
          { header: 'Material', key: 'materialName', width: 2.4 },
          { header: 'Quantity', key: 'quantity', width: 1, align: 'right' },
          { header: 'Unit', key: 'unit', width: 0.7, align: 'center' },
        ],
        rows: topMaterials.map((mat, index) => ({
          rank: index + 1,
          materialName: mat.materialName,
          quantity: mat.quantity,
          unit: mat.unit,
        })),
      },
      {
        title: 'Inward vs Outward Trend',
        // Already shown as a bar chart above, so the PDF skips the table.
        hideInPdf: true,
        columns: [
          { header: 'Month', key: 'month', width: 1.2 },
          { header: 'Inward', key: 'inward', width: 1, align: 'right' },
          { header: 'Outward', key: 'outward', width: 1, align: 'right' },
        ],
        rows: trend.map((item) => ({
          month: item.month,
          inward: item.inward,
          outward: item.outward,
        })),
      },
      {
        title: 'Recent Alerts',
        note: 'Latest 10 system-generated alerts',
        columns: [
          { header: 'Date', key: 'date', width: 1.1 },
          { header: 'Alert', key: 'title', width: 2 },
          { header: 'Material', key: 'materialName', width: 1.4 },
          { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
          { header: 'Type', key: 'type', width: 1 },
          { header: 'Status', key: 'status', width: 0.8 },
        ],
        rows: reportAlerts.map((alert) => ({
          date: new Date(alert.createdAt).toLocaleString(),
          title: alert.title,
          materialName: alert.materialName,
          unit: alert.unit,
          type: alert.type,
          status: alert.status,
        })),
      },
    ],
  };
}

export interface InventoryReportInput {
  summary?: InventorySummary;
  materials: InventoryMaterial[];
  trend: InventoryTrendItem[];
  topMaterials: TopMaterial[];
  unitFilter: UnitFilter;
}

export function buildInventoryReport(input: InventoryReportInput): ExportReport {
  const { summary, materials, trend, topMaterials, unitFilter } = input;
  const kpis: ExportKpi[] = [];
  const unitsToExport: DisplayUnit[] =
    unitFilter === 'All Units' ? DISPLAY_UNITS : [unitFilter];
  const byUnitValues = summary?.byUnit;

  if (byUnitValues) {
    // Kept unit-major so the PDF can lay the three unit metrics out on one row
    // (Inward, Outward, Current Stock) for each measurement unit.
    unitsToExport.forEach((unit) => {
      kpis.push({
        label: `Total Inward (${UNIT_LABELS[unit]})`,
        value: byUnitValues[unit]?.inward ?? 0,
      });
      kpis.push({
        label: `Total Outward (${UNIT_LABELS[unit]})`,
        value: byUnitValues[unit]?.outward ?? 0,
      });
      kpis.push({
        label: `Current Stock (${UNIT_LABELS[unit]})`,
        value: byUnitValues[unit]?.currentStock ?? 0,
      });
    });
  }

  kpis.push({ label: 'Total Materials', value: summary?.totalMaterials ?? 0 });
  kpis.push({ label: 'Materials In Stock', value: summary?.materialsInStock ?? 0 });
  kpis.push({ label: 'Materials Expired', value: summary?.materialsExpired ?? 0 });

  const activeAllMaterials = materials.filter((material) => !material.expired);
  const expiredAllMaterials = materials.filter((material) => material.expired);

  const topByUnit = DISPLAY_UNITS.reduce<Record<DisplayUnit, InventoryMaterial[]>>(
    (acc, unit) => {
      acc[unit] = materials
        .filter((material) => material.unit === unit && material.currentStock > 0)
        .slice(0, 6);
      return acc;
    },
    { KG: [], LITRE: [], NOS: [] }
  );

  const selectedUnitTopMaterials = topMaterials
    .filter((material) => material.quantity > 0)
    .slice(0, 6)
    .map((material) => ({
      materialName: material.materialName,
      quantity: material.quantity,
    }));

  const materialColumns = [
    { header: 'Material', key: 'materialName', width: 1.9 },
    { header: 'Supplier', key: 'supplierName', width: 1.6 },
    { header: 'Unit', key: 'unit', width: 0.6, align: 'center' as const },
    { header: 'Total Inward', key: 'totalInward', width: 0.9, align: 'right' as const },
    { header: 'Total Outward', key: 'totalOutward', width: 0.9, align: 'right' as const },
    { header: 'Current Stock', key: 'currentStock', width: 1, align: 'right' as const },
    { header: 'Batches', key: 'batchCount', width: 0.7, align: 'right' as const },
    { header: 'Last Inward', key: 'lastInward', width: 1 },
    { header: 'Last Outward', key: 'lastOutward', width: 1 },
    { header: 'Expired Qty', key: 'expiredQuantity', width: 0.8, align: 'right' as const },
    { header: 'Status', key: 'statusLabel', width: 1 },
    { header: 'Min Qty Hit', key: 'minQtyHit', width: 0.8, align: 'center' as const },
  ];

  const materialRows = (items: InventoryMaterial[]) =>
    items.map((material) => {
      const minHit = material.minQuantityHit && !material.expired;

      return {
        materialName: material.materialName,
        supplierName:
          material.supplierName || material.suppliers.join(', ') || '-',
        unit: UNIT_LABELS[material.unit],
        totalInward: material.totalInward,
        totalOutward: material.totalOutward,
        currentStock: material.currentStock,
        batchCount: material.batchCount,
        lastInward: material.lastInward
          ? new Date(material.lastInward).toLocaleDateString()
          : '-',
        lastOutward: material.lastOutward
          ? new Date(material.lastOutward).toLocaleDateString()
          : '-',
        expiredQuantity: material.expiredQuantity,
        statusLabel: material.expired
          ? 'Expired'
          : minHit
          ? 'Min Qty hit'
          : material.status === 'IN_STOCK'
          ? 'In Stock'
          : 'Out of Stock',
        minQtyHit: material.minQuantityHit ? 'Yes' : 'No',
      };
    });

  return {
    title: 'Inventory Report',
    subtitle: 'Monitor inward, outward, and current material stock',
    fileName: 'inventory-report',
    filters: [
      `Unit: ${unitFilter === 'All Units' ? 'All Units' : UNIT_LABELS[unitFilter]}`,
    ],
    kpis,
    charts: [
      {
        type: 'bar',
        title: 'Inward vs Outward Trend',
        note: 'Monthly movement totals',
        categories: trend.map((item) => item.month),
        series:
          unitFilter === 'All Units'
            ? [
                {
                  name: 'Inward KG',
                  color: '#2563eb',
                  values: trend.map((item) => item.byUnit?.KG.inward ?? 0),
                },
                {
                  name: 'Outward KG',
                  color: '#93c5fd',
                  values: trend.map((item) => item.byUnit?.KG.outward ?? 0),
                },
                {
                  name: 'Inward LTR',
                  color: '#ea580c',
                  values: trend.map((item) => item.byUnit?.LITRE.inward ?? 0),
                },
                {
                  name: 'Outward LTR',
                  color: '#fdba74',
                  values: trend.map((item) => item.byUnit?.LITRE.outward ?? 0),
                },
                {
                  name: 'Inward NOS',
                  color: '#16a34a',
                  values: trend.map((item) => item.byUnit?.NOS.inward ?? 0),
                },
                {
                  name: 'Outward NOS',
                  color: '#86efac',
                  values: trend.map((item) => item.byUnit?.NOS.outward ?? 0),
                },
              ]
            : [
                {
                  name: 'Inward',
                  color: '#2563eb',
                  values: trend.map((item) => item.inward ?? 0),
                },
                {
                  name: 'Outward',
                  color: '#f97316',
                  values: trend.map((item) => item.outward ?? 0),
                },
              ],
      },
      ...(unitFilter === 'All Units'
        ? DISPLAY_UNITS.map((unit) => ({
            type: 'pie' as const,
            title: `Top Stock Materials (${UNIT_LABELS[unit]})`,
            note: 'Highest stock holdings',
            data: topByUnit[unit].map((material) => ({
              label: material.materialName,
              value: material.currentStock ?? 0,
            })),
          }))
        : [
            {
              type: 'pie' as const,
              title: `Top Stock Materials (${UNIT_LABELS[unitFilter]})`,
              note: 'Highest stock holdings',
              data: selectedUnitTopMaterials.map((material) => ({
                label: material.materialName,
                value: material.quantity ?? 0,
              })),
            },
          ]),
    ],
    tables: [
      {
        title: 'Inward vs Outward Trend',
        // Already shown as a bar chart above, so the PDF skips the table.
        hideInPdf: true,
        columns: [
          { header: 'Month', key: 'month', width: 1.2 },
          { header: 'Inward', key: 'inward', width: 1, align: 'right' },
          { header: 'Outward', key: 'outward', width: 1, align: 'right' },
        ],
        rows: trend.map((item) => ({
          month: item.month,
          inward: item.inward,
          outward: item.outward,
        })),
      },
      {
        title: 'Top Materials by Current Stock',
        columns: [
          { header: 'Rank', key: 'rank', width: 0.6, align: 'center' },
          { header: 'Material', key: 'materialName', width: 2.4 },
          { header: 'Quantity', key: 'quantity', width: 1, align: 'right' },
          { header: 'Unit', key: 'unit', width: 0.7, align: 'center' },
        ],
        rows: topMaterials
          .filter((material) => material.quantity > 0)
          .slice(0, 6)
          .map((material, index) => ({
            rank: index + 1,
            materialName: material.materialName,
            quantity: material.quantity,
            unit: material.unit,
          })),
      },
      {
        title: 'Material Inventory Status',
        note: `${materials.length} material(s) - ${activeAllMaterials.length} active stock, ${expiredAllMaterials.length} expired stock`,
        columns: materialColumns,
        rows: [
          ...materialRows(activeAllMaterials),
          ...materialRows(expiredAllMaterials),
        ],
      },
    ],
  };
}

export interface InwardReportInput {
  data: Inward[];
  unitFilter: UnitFilter;
  filters: ListFilters;
}

export function buildInwardReport(input: InwardReportInput): ExportReport {
  const { data, unitFilter, filters } = input;

  const filteredData = (() => {
    let result = [...data];

    if (unitFilter !== 'All Units') {
      result = result.filter((item) => item.unit === unitFilter);
    }

    if (filters.search.trim()) {
      result = result.filter((item) =>
        item.materialName.toLowerCase().includes(filters.search.toLowerCase())
      );
    }

    if (filters.status !== 'All') {
      result = result.filter(
        (item) => (item.isExpired ? 'Expired' : 'Active') === filters.status
      );
    }

    if (filters.sort) {
      result.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return filters.sort === 'asc' ? ta - tb : tb - ta;
      });
    }

    return applyDateRange(result, filters.dateFrom, filters.dateTo);
  })();

  const unitFilteredData =
    unitFilter === 'All Units'
      ? data
      : data.filter((item) => item.unit === unitFilter);

  const perUnit = DISPLAY_UNITS.reduce<
    Record<string, { total: number; active: number; expired: number; quantity: number }>
  >((acc, unit) => {
    const unitData = unitFilteredData.filter((d) => d.unit === unit);
    acc[unit] = {
      total: unitData.length,
      active: unitData.filter((d) => !d.isExpired).length,
      expired: unitData.filter((d) => d.isExpired).length,
      quantity: unitData.reduce((sum, d) => sum + (d.quantity ?? 0), 0),
    };
    return acc;
  }, {});

  const supplierMap = new Map<string, number>();
  unitFilteredData.forEach((d) => {
    if (!d.supplierName) return;
    supplierMap.set(
      d.supplierName,
      (supplierMap.get(d.supplierName) || 0) + (d.quantity ?? 0)
    );
  });

  const supplierChartData = Array.from(supplierMap.entries())
    .map(([name, quantity]) => ({
      name:
        (name || 'Unknown').length > 15
          ? (name || 'Unknown').slice(0, 12) + '...'
          : name || 'Unknown',
      quantity: Math.round(quantity * 100) / 100,
    }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const stringToColor = (str: string) => {
    if (!str) return '#94a3b8';
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 70%, 50%)`;
  };

  const materialMap = new Map<string, number>();
  unitFilteredData.forEach((d) => {
    if (!d.materialName) return;
    materialMap.set(
      d.materialName,
      (materialMap.get(d.materialName) || 0) + (d.quantity ?? 0)
    );
  });

  const materialChartData = Array.from(materialMap.entries())
    .map(([name, quantity]) => ({
      name,
      value: Math.round(quantity * 100) / 100,
      fill: stringToColor(name),
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  const kpis: ExportKpi[] = [];
  const unitsToExport: DisplayUnit[] =
    unitFilter === 'All Units' ? DISPLAY_UNITS : [unitFilter];
  // Unit-major so every unit keeps its four metrics together in the PDF.
  unitsToExport.forEach((unit) => {
    kpis.push({
      label: `Total Materials (${UNIT_LABELS[unit]})`,
      value: perUnit[unit].total,
    });
    kpis.push({
      label: `Active Items (${UNIT_LABELS[unit]})`,
      value: perUnit[unit].active,
    });
    kpis.push({
      label: `Expired (${UNIT_LABELS[unit]})`,
      value: perUnit[unit].expired,
    });
    kpis.push({
      label: `Total Quantity (${UNIT_LABELS[unit]})`,
      value: Math.round(perUnit[unit].quantity * 100) / 100,
    });
  });

  return {
    title: 'Inward Material Report',
    subtitle: 'Track incoming materials, monitor inventory, and manage suppliers',
    fileName: 'inward-report',
    filters: [
      `Unit: ${unitFilter === 'All Units' ? 'All Units' : UNIT_LABELS[unitFilter]}`,
      `Search: ${filters.search.trim() || 'None'}`,
      `Status: ${filters.status}`,
      `Sort: ${filters.sort === 'asc' ? 'Oldest first' : 'Newest first'}`,
    ],
    kpis,
    charts: [
      {
        type: 'bar',
        title: 'Top Suppliers by Quantity',
        note: 'Highest inward volumes',
        categories: supplierChartData.map((row) => row.name),
        series: [
          {
            name: 'Quantity',
            color: '#2563eb',
            values: supplierChartData.map((row) => row.quantity ?? 0),
          },
        ],
      },
      {
        type: 'pie',
        title: 'Total Material Quantity',
        note: 'Share of inward quantity by material',
        data: materialChartData.map((row) => ({
          label: row.name,
          value: row.value ?? 0,
        })),
      },
    ],
    tables: [
      {
        title: 'Top Suppliers by Quantity',
        columns: [
          { header: 'Supplier', key: 'name', width: 2 },
          { header: 'Quantity', key: 'quantity', width: 1, align: 'right' },
        ],
        rows: supplierChartData.map((row) => ({
          name: row.name,
          quantity: row.quantity,
        })),
      },
      {
        title: 'Total Material Quantity',
        note: 'Inventory distribution by material type',
        columns: [
          { header: 'Material', key: 'name', width: 2 },
          { header: 'Quantity', key: 'value', width: 1, align: 'right' },
        ],
        rows: materialChartData.map((row) => ({
          name: row.name,
          value: row.value,
        })),
      },
      {
        title: 'Materials Entry List',
        note: `${filteredData.length} record(s) for the current filters`,
        columns: [
          { header: 'ID', key: 'id', width: 0.5, align: 'center' },
          { header: 'Material', key: 'materialName', width: 1.7 },
          { header: 'Supplier', key: 'supplierName', width: 1.5 },
          { header: 'GRN No.', key: 'grnNumber', width: 1.1 },
          { header: 'Quantity', key: 'quantity', width: 0.9, align: 'right' },
          { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
          { header: 'Bags', key: 'bags', width: 0.6, align: 'center' },
          { header: 'Entry Date', key: 'entryDate', width: 1 },
          { header: 'Mfg Date', key: 'mfgDate', width: 1 },
          { header: 'Exp Date', key: 'expDate', width: 1 },
          { header: 'Min Qty', key: 'minQuantity', width: 0.8, align: 'right' },
          { header: 'Status', key: 'statusLabel', width: 0.9 },
          { header: 'QR Status', key: 'qrStatus', width: 0.8 },
        ],
        rows: filteredData.map((item) => {
          const bags =
            !item.quantity || !item.bagWeight
              ? item.storedAsWhole
                ? 1
                : 0
              : item.storedAsWhole
              ? 1
              : Math.ceil(item.quantity / item.bagWeight);

          return {
            id: item.id,
            materialName: item.materialName,
            supplierName: item.supplierName,
            grnNumber: item.grnNumber || '-',
            quantity: item.quantity ?? 0,
            unit: item.unit,
            bags,
            entryDate: item.createdAt
              ? new Date(item.createdAt).toLocaleDateString()
              : '-',
            mfgDate: item.mfgDate
              ? new Date(item.mfgDate).toLocaleDateString()
              : '-',
            expDate: item.expDate
              ? new Date(item.expDate).toLocaleDateString()
              : '-',
            minQuantity:
              item.minQuantity === null || item.minQuantity === undefined
                ? '-'
                : item.minQuantity,
            statusLabel: item.isExpired ? 'Expired' : 'Active',
            qrStatus:
              item.qrCodes && item.qrCodes.length > 0
                ? `QR (${item.qrCodes.length})`
                : 'No QR',
          };
        }),
      },
    ],
  };
}

export interface OutwardReportInput {
  data: Outward[];
  requisitions: RequisitionItem[];
  stats: { total?: number; pending?: number; completed?: number };
  filters: ListFilters;
}

export function buildOutwardReport(input: OutwardReportInput): ExportReport {
  const { data, requisitions, stats, filters } = input;

  const filteredData = (() => {
    let result = [...data];

    if (filters.search.trim()) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (r) =>
          r.outwardNumber?.toLowerCase().includes(q) ||
          r.materialName?.toLowerCase().includes(q)
      );
    }

    if (filters.status !== 'All') {
      result = result.filter((r) => r.status === filters.status);
    }

    result.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return filters.sort === 'asc' ? ta - tb : tb - ta;
    });

    return applyDateRange(result, filters.dateFrom, filters.dateTo);
  })();

  const kpis: ExportKpi[] = [
    { label: 'Total Outwards', value: stats.total ?? 0 },
    { label: 'Pending Issues', value: stats.pending ?? 0 },
    { label: 'Completed', value: stats.completed ?? 0 },
  ];

  return {
    title: 'Outward Material Report',
    subtitle: 'Track and manage material dispatches from production',
    fileName: 'outward-report',
    filters: [
      `Search: ${filters.search.trim() || 'None'}`,
      `Status: ${filters.status}`,
      `Sort: ${filters.sort === 'asc' ? 'Oldest first' : 'Newest first'}`,
    ],
    kpis,
    tables: [
      {
        title: 'Pending Requisitions for Approval',
        columns: [
          { header: 'Requisition No.', key: 'requisitionNumber', width: 1.3 },
          { header: 'Material', key: 'materialName', width: 1.6 },
          { header: 'Supplier', key: 'supplierName', width: 1.4 },
          { header: 'Quantity', key: 'quantity', width: 1, align: 'right' },
          { header: 'Requested By', key: 'requestedBy', width: 1.2 },
          { header: 'Requested At', key: 'requestedAt', width: 1.1 },
        ],
        rows: requisitions.map((item) => ({
          requisitionNumber: item.requisitionNumber,
          materialName: item.materialName,
          supplierName: item.supplierName ?? '-',
          quantity: `${item.requiredQuantity} ${item.unit}`,
          requestedBy: item.requestedBy || '-',
          requestedAt: item.requestedAt
            ? new Date(item.requestedAt).toLocaleString()
            : '-',
        })),
      },
      {
        title: 'Outwards Entry List',
        note: `${filteredData.length} record(s) for the current filters`,
        columns: [
          { header: 'ID', key: 'id', width: 0.5, align: 'center' },
          { header: 'Outward No.', key: 'outwardNumber', width: 1.3 },
          { header: 'Material', key: 'materialName', width: 1.8 },
          { header: 'Quantity', key: 'quantity', width: 0.9, align: 'right' },
          { header: 'Bags Scanned', key: 'bags', width: 1, align: 'center' },
          { header: 'Created Date', key: 'createdAt', width: 1.1 },
          { header: 'Status', key: 'status', width: 0.9 },
        ],
        rows: filteredData.map((item) => {
          const scanned = item.qrScanStatus?.scannedBags || 0;
          const total = item.qrScanStatus?.totalBags || 0;

          return {
            id: item.id,
            outwardNumber: item.outwardNumber || '-',
            materialName: item.materialName || '-',
            quantity: item.quantity ?? 0,
            bags: `${scanned}/${total}`,
            createdAt: item.createdAt
              ? new Date(item.createdAt).toLocaleDateString()
              : '-',
            status: item.status || '-',
          };
        }),
      },
    ],
  };
}

export interface ReportHistoryItem {
  id: number;
  title: string;
  reportType: string;
  generatedBy: string;
  status: string;
  format?: string | null;
  fileName?: string | null;
  createdAt: string;
}

export interface HistoryReportInput {
  reports: ReportHistoryItem[];
  dateFrom?: string;
  dateTo?: string;
}

export function buildHistoryReport(input: HistoryReportInput): ExportReport {
  const { reports, dateFrom, dateTo } = input;

  const filteredData = applyDateRange(reports, dateFrom, dateTo)
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const pdfCount = filteredData.filter(
    (item) => (item.format ?? '').toLowerCase() === 'pdf'
  ).length;
  const excelCount = filteredData.filter(
    (item) => (item.format ?? '').toLowerCase() === 'excel'
  ).length;

  const kpis: ExportKpi[] = [
    { label: 'Total Reports', value: filteredData.length },
    { label: 'PDF Reports', value: pdfCount },
    { label: 'Excel Reports', value: excelCount },
  ];

  return {
    title: 'Report History',
    subtitle: 'Generated reports history for the selected date range',
    fileName: 'report-history',
    filters: [
      `From: ${dateFrom || 'All'}`,
      `To: ${dateTo || 'All'}`,
    ],
    kpis,
    tables: [
      {
        title: 'Generated Reports',
        note: `${filteredData.length} record(s) for the selected date range`,
        columns: [
          { header: 'ID', key: 'id', width: 0.5, align: 'center' },
          { header: 'Title', key: 'title', width: 2 },
          { header: 'Type', key: 'reportType', width: 1.3 },
          { header: 'Format', key: 'format', width: 0.7, align: 'center' },
          { header: 'Generated By', key: 'generatedBy', width: 1.3 },
          { header: 'Status', key: 'status', width: 0.9 },
          { header: 'Created At', key: 'createdAt', width: 1.2 },
        ],
        rows: filteredData.map((item) => ({
          id: item.id,
          title: item.title,
          reportType: item.reportType,
          format: item.format ? String(item.format).toUpperCase() : '-',
          generatedBy: item.generatedBy || '-',
          status: item.status || '-',
          createdAt: item.createdAt
            ? new Date(item.createdAt).toLocaleString()
            : '-',
        })),
      },
    ],
  };
}

export interface RequisitionReportInput {
  requisitions: RequisitionItem[];
  filters: ListFilters;
}

export function buildRequisitionReport(input: RequisitionReportInput): ExportReport {
  const { requisitions, filters } = input;

  const filteredData = (() => {
    let result = [...requisitions];

    if (filters.search?.trim()) {
      const search = filters.search.toLowerCase();
      result = result.filter((item) =>
        item.materialName.toLowerCase().includes(search)
      );
    }

    if (filters.status !== 'All') {
      result = result.filter((item) => item.status === filters.status);
    }

    if (filters.sort) {
      result.sort((a, b) => {
        const ta = new Date(a.createdAt).getTime();
        const tb = new Date(b.createdAt).getTime();
        return filters.sort === 'asc' ? ta - tb : tb - ta;
      });
    }

    return applyDateRange(result, filters.dateFrom, filters.dateTo);
  })();

  const statusCounts: Record<string, number> = {};
  requisitions.forEach((r) => {
    statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
  });

  const kpis: ExportKpi[] = [
    { label: 'Total Requisitions', value: requisitions.length },
    { label: 'Pending', value: statusCounts['Pending'] || 0 },
    { label: 'Approved', value: statusCounts['Approved'] || 0 },
    { label: 'Rejected', value: statusCounts['Rejected'] || 0 },
    { label: 'Fulfilled', value: statusCounts['Fulfilled'] || 0 },
  ];

  return {
    title: 'Material Requisition Report',
    subtitle: 'Requisition requests linking inward materials to outward dispatch',
    fileName: 'requisition-report',
    filters: [
      `Search: ${filters.search?.trim() || 'None'}`,
      `Status: ${filters.status}`,
      `Sort: ${filters.sort === 'asc' ? 'Oldest first' : 'Newest first'}`,
    ],
    kpis,
    tables: [
      {
        title: 'Requisition Requests',
        note: `${filteredData.length} record(s) for the current filters`,
        columns: [
          { header: 'Requisition No.', key: 'requisitionNumber', width: 1.3 },
          { header: 'Material', key: 'materialName', width: 1.6 },
          { header: 'Supplier', key: 'supplierName', width: 1.4 },
          { header: 'Batch', key: 'batchNumber', width: 1 },
          { header: 'Quantity', key: 'requiredQuantity', width: 0.9, align: 'right' },
          { header: 'Unit', key: 'unit', width: 0.6, align: 'center' },
          { header: 'Bags', key: 'numberOfBags', width: 0.6, align: 'center' },
          { header: 'Status', key: 'status', width: 0.9 },
          { header: 'Requested By', key: 'requestedBy', width: 1.2 },
          { header: 'Requested At', key: 'requestedAt', width: 1.1 },
          { header: 'Notes', key: 'notes', width: 1.6 },
        ],
        rows: filteredData.map((item) => ({
          requisitionNumber: item.requisitionNumber,
          materialName: item.materialName,
          supplierName: item.supplierName ?? '-',
          batchNumber: item.batchNumber ?? '-',
          requiredQuantity: item.requiredQuantity,
          unit: item.unit,
          numberOfBags: item.numberOfBags ?? '-',
          status: item.status,
          requestedBy: item.requestedBy || '-',
          requestedAt: item.requestedAt
            ? new Date(item.requestedAt).toLocaleString()
            : '-',
          notes: item.notes ?? '-',
        })),
      },
    ],
  };
}