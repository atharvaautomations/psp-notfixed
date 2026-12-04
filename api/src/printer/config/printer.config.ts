export type PrinterKind = 'inward' | 'weighing' | 'mixing' | 'qc';

export interface PrinterEndpoint {
  ip: string;
  port: number;
}

/**
 * Live printer endpoints used by the printing services.
 *
 * The values below are factory defaults only. They are replaced on startup and
 * whenever a printer is saved on the System Configuration page with the values
 * stored in the SystemDevice table (see PRINTER_DEVICE_KEYS). The transport
 * itself is untouched: raw TCP to the configured port.
 */
export const PRINTERS: Record<PrinterKind, PrinterEndpoint> = {
  inward: {
    ip: '192.168.1.75',
    port: 9100,
  },

  weighing: {
    ip: '192.168.1.75',
    port: 9100,
  },

  mixing: {
    ip: '192.168.1.75',
    port: 9100,
  },

  qc: {
    ip: '192.168.1.75',
    port: 9100,
  },
};

/**
 * System Config device key backing each printer role. The System Configuration
 * page exposes these rows as Printer 1..Printer 4.
 */
export const PRINTER_DEVICE_KEYS: Record<PrinterKind, string> = {
  inward: 'PRINTER_1',
  weighing: 'PRINTER_2',
  mixing: 'PRINTER_3',
  qc: 'PRINTER_4',
};

export const PRINTER_KIND_LABELS: Record<PrinterKind, string> = {
  inward: 'Inward labels',
  weighing: 'Weighing labels',
  mixing: 'Mixing labels',
  qc: 'QC labels',
};

export interface PrinterDeviceConfig {
  key: string;
  host: string;
  port: number | null;
}

/**
 * Apply operator-managed printer addresses to the runtime endpoints. Rows with
 * an empty host are ignored so a blank value never breaks printing.
 */
export function applyPrinterDeviceConfig(
  devices: PrinterDeviceConfig[]
): void {
  (Object.keys(PRINTERS) as PrinterKind[]).forEach((kind) => {
    const device = devices.find((item) => item.key === PRINTER_DEVICE_KEYS[kind]);

    if (!device) {
      return;
    }

    const host = device.host?.trim();

    if (!host) {
      return;
    }

    PRINTERS[kind].ip = host;

    if (device.port) {
      PRINTERS[kind].port = device.port;
    }
  });
}
