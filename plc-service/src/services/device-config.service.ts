import axios from 'axios';

import { PlcType } from '../config/plc-type';
import { PlcService } from './plc.service';

const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:3000';

const syncIntervalMs = 30_000;

const firstSyncDelayMs = 3_000;

interface PlcDeviceEndpoint {
  key: string;
  host: string;
  port: number | null;
  enabled: boolean;
}

const DEVICE_PLC_TYPE: Record<string, PlcType> = {
  PRODUCTION_PLC: PlcType.PRODUCTION,
  MIXING_PLC: PlcType.MIXING,
};

/**
 * Keeps the PLC hosts in sync with the addresses saved on the System
 * Configuration page. The PLC service has no user session, so it reads the
 * device rows from the backend and reconnects only when an address changes.
 */
export class DeviceConfigService {
  private timer?: NodeJS.Timeout;

  private syncing = false;

  constructor(private readonly plcService: PlcService) {}

  start(): void {
    setTimeout(() => {
      void this.sync();
    }, firstSyncDelayMs).unref();

    this.timer = setInterval(() => {
      void this.sync();
    }, syncIntervalMs);

    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private async sync(): Promise<void> {
    if (this.syncing) {
      return;
    }

    this.syncing = true;

    try {
      const { data } = await axios.get(`${backendUrl}/device-config/plcs`, {
        timeout: 3000,
      });

      const devices: PlcDeviceEndpoint[] = Array.isArray(data?.devices)
        ? data.devices
        : [];

      for (const device of devices) {
        const type = DEVICE_PLC_TYPE[device.key];

        const host = device.host?.trim();

        if (!type || !host) {
          continue;
        }

        await this.plcService.updateConnection(type, host, device.port ?? 502);
      }
    } catch {
      // Backend not reachable yet: keep the currently configured addresses.
    } finally {
      this.syncing = false;
    }
  }
}
