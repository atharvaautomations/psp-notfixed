import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as net from 'net';

import { PrismaService } from '../prisma/prisma.service';
import { applyPrinterDeviceConfig } from '../printer/config/printer.config';

import { UpdateDeviceDto } from './dto/update-device.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { UpdateSettingDto } from './dto/update-setting.dto';

import { HealthResult } from './system-health.types';

/**
 * Baseline configuration used to (re)populate an empty installation so the
 * System Configuration page always reflects real, editable database values.
 */
const DEFAULT_DEVICES: Prisma.SystemDeviceCreateManyInput[] = [
  { key: 'PRODUCTION_PLC', name: 'Production PLC', type: 'PLC', host: '192.168.1.5', port: 502, protocol: 'MODBUS_TCP', sortOrder: 1 },
  { key: 'MIXING_PLC', name: 'Mixing PLC', type: 'PLC', host: '192.168.1.6', port: 502, protocol: 'MODBUS_TCP', sortOrder: 2 },
  { key: 'PRINTER_1', name: 'Printer 1', type: 'PRINTER', host: '192.168.1.71', port: 9100, protocol: 'TCP', sortOrder: 10 },
  { key: 'PRINTER_2', name: 'Printer 2', type: 'PRINTER', host: '192.168.1.72', port: 9100, protocol: 'TCP', sortOrder: 11 },
  { key: 'PRINTER_3', name: 'Printer 3', type: 'PRINTER', host: '192.168.1.73', port: 9100, protocol: 'TCP', sortOrder: 12 },
  { key: 'PRINTER_4', name: 'Printer 4', type: 'PRINTER', host: '192.168.1.74', port: 9100, protocol: 'TCP', sortOrder: 13 },
];

const DEFAULT_SERVICES: Prisma.SystemServiceCreateManyInput[] = [
  { key: 'BACKEND', name: 'Backend API', type: 'BACKEND', host: '127.0.0.1', port: 3001, healthPath: '/health', sortOrder: 1 },
  { key: 'FRONTEND', name: 'Frontend', type: 'FRONTEND', host: '127.0.0.1', port: 3000, sortOrder: 2 },
  { key: 'DATABASE', name: 'PostgreSQL', type: 'DATABASE', host: '127.0.0.1', port: 5432, sortOrder: 3 },
  { key: 'PLC_SERVICE', name: 'PLC Service', type: 'PLC_SERVICE', host: '127.0.0.1', port: 4000, healthPath: '/health', sortOrder: 4 },
];

const DEFAULT_SETTINGS: Prisma.SystemSettingCreateManyInput[] = [
  { key: 'SITE_NAME', value: 'Rubber MES Plant', description: 'Deployment site name' },
  { key: 'SERVER_IP', value: '127.0.0.1', description: 'Main MES server IP address' },
  { key: 'LAN_SUBNET', value: '192.168.1.0/24', description: 'MES LAN subnet' },
  { key: 'DEFAULT_CONNECTION_TIMEOUT', value: '5000', description: 'Default device connection timeout in milliseconds' },
  { key: 'DEVICE_RETRY_COUNT', value: '3', description: 'Number of retries before marking device unhealthy' },
  { key: 'PLC_POLL_INTERVAL', value: '1000', description: 'PLC polling interval in milliseconds' },
];

@Injectable()
export class SystemConfigService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  private defaultsEnsured = false;

  async onModuleInit() {
    await this.ensureDefaults();
    await this.applyRuntimeDeviceConfig();
  }

  /**
   * Load the operator-managed device addresses into the runtime configuration
   * used by the communication services, so an address saved on the System
   * Configuration page is what the services actually connect to.
   */
  private async applyRuntimeDeviceConfig() {
    const devices = await this.prisma.systemDevice.findMany({
      select: {
        key: true,
        type: true,
        host: true,
        port: true,
      },
    });

    applyPrinterDeviceConfig(
      devices.filter((device) => device.type === 'PRINTER')
    );
  }

  /**
   * PLC endpoints for the PLC service. The PLC service has no user session, so
   * it reads the same values the System Configuration page writes.
   */
  async getPlcEndpoints() {
    await this.ensureDefaults();

    const devices = await this.prisma.systemDevice.findMany({
      where: {
        type: 'PLC',
      },
      orderBy: {
        sortOrder: 'asc',
      },
      select: {
        key: true,
        host: true,
        port: true,
        enabled: true,
      },
    });

    return { devices };
  }

  /**
   * Populate missing baseline rows once. Existing rows are never overwritten,
   * so values edited from the System Configuration page are preserved.
   */
  private async ensureDefaults() {
    if (this.defaultsEnsured) {
      return;
    }

    await Promise.all([
      ...DEFAULT_DEVICES.map((device) =>
        this.prisma.systemDevice.upsert({
          where: { key: device.key },
          update: {},
          create: device,
        })
      ),
      ...DEFAULT_SERVICES.map((service) =>
        this.prisma.systemService.upsert({
          where: { key: service.key },
          update: {},
          create: service,
        })
      ),
      ...DEFAULT_SETTINGS.map((setting) =>
        this.prisma.systemSetting.upsert({
          where: { key: setting.key },
          update: {},
          create: setting,
        })
      ),
    ]);

    this.defaultsEnsured = true;
  }

  async getDevices() {
    await this.ensureDefaults();

    return this.prisma.systemDevice.findMany({
      orderBy: [
        {
          sortOrder: 'asc',
        },
        {
          name: 'asc',
        },
      ],
    });
  }

  async getDevice(key: string) {
    const device = await this.prisma.systemDevice.findUnique({
      where: {
        key,
      },
    });

    if (!device) {
      throw new NotFoundException('System device not found');
    }

    return device;
  }

  async updateDevice(key: string, dto: UpdateDeviceDto) {
    await this.getDevice(key);

    const device = await this.prisma.systemDevice.update({
      where: {
        key,
      },
      data: dto,
    });

    // Keep the runtime endpoints in step with what the operator just saved.
    await this.applyRuntimeDeviceConfig();

    return device;
  }

  async getServices() {
    await this.ensureDefaults();

    return this.prisma.systemService.findMany({
      orderBy: [
        {
          sortOrder: 'asc',
        },
        {
          name: 'asc',
        },
      ],
    });
  }

  async getService(key: string) {
    const service = await this.prisma.systemService.findUnique({
      where: {
        key,
      },
    });

    if (!service) {
      throw new NotFoundException('System service not found');
    }

    return service;
  }

  async updateService(key: string, dto: UpdateServiceDto) {
    await this.getService(key);

    return this.prisma.systemService.update({
      where: {
        key,
      },
      data: dto,
    });
  }

  async getSettings() {
    await this.ensureDefaults();

    return this.prisma.systemSetting.findMany({
      orderBy: {
        key: 'asc',
      },
    });
  }

  async updateSetting(key: string, dto: UpdateSettingDto) {
    const setting = await this.prisma.systemSetting.findUnique({
      where: {
        key,
      },
    });

    if (!setting) {
      throw new NotFoundException('System setting not found');
    }

    return this.prisma.systemSetting.update({
      where: {
        key,
      },
      data: dto,
    });
  }

  private checkTcpConnection(
    host: string,
    port: number,
    timeout = 3000
  ): Promise<{
    success: boolean;
    responseTimeMs: number;
    message?: string;
  }> {
    return new Promise((resolve) => {
      const socket = new net.Socket();

      const startedAt = Date.now();
      let finished = false;

      const finish = (success: boolean, message?: string) => {
        if (finished) {
          return;
        }

        finished = true;

        const responseTimeMs = Date.now() - startedAt;

        socket.destroy();

        resolve({
          success,
          responseTimeMs,
          message,
        });
      };

      socket.setTimeout(timeout);

      socket.once('connect', () => {
        finish(true, 'Connection successful');
      });

      socket.once('timeout', () => {
        finish(false, 'Connection timed out');
      });

      socket.once('error', (error) => {
        finish(false, error.message);
      });

      socket.connect(port, host);
    });
  }

  async checkDeviceHealth(key: string): Promise<HealthResult> {
    const device = await this.getDevice(key);

    const checkedAt = new Date();

    if (!device.enabled) {
      return {
        key: device.key,
        name: device.name,
        category: 'DEVICE',
        status: 'DISABLED',
        host: device.host,
        port: device.port,
        responseTimeMs: null,
        checkedAt,
        message: 'Device is disabled',
      };
    }

    if (!device.port) {
      return {
        key: device.key,
        name: device.name,
        category: 'DEVICE',
        status: 'WARNING',
        host: device.host,
        port: device.port,
        responseTimeMs: null,
        checkedAt,
        message: 'No port configured',
      };
    }

    const result = await this.checkTcpConnection(device.host, device.port);

    return {
      key: device.key,
      name: device.name,
      category: 'DEVICE',
      status: result.success ? 'ONLINE' : 'OFFLINE',
      host: device.host,
      port: device.port,
      responseTimeMs: result.responseTimeMs,
      checkedAt,
      message: result.message,
    };
  }

  private async checkDatabaseHealth(service: {
    key: string;
    name: string;
    host: string;
    port: number;
    enabled: boolean;
  }): Promise<HealthResult> {
    const startedAt = Date.now();
    const checkedAt = new Date();

    if (!service.enabled) {
      return {
        key: service.key,
        name: service.name,
        category: 'SERVICE',
        status: 'DISABLED',
        host: service.host,
        port: service.port,
        responseTimeMs: null,
        checkedAt,
        message: 'Service is disabled',
      };
    }

    try {
      await this.prisma.$queryRaw`SELECT 1`;

      return {
        key: service.key,
        name: service.name,
        category: 'SERVICE',
        status: 'ONLINE',
        host: service.host,
        port: service.port,
        responseTimeMs: Date.now() - startedAt,
        checkedAt,
        message: 'Database query successful',
      };
    } catch (error) {
      return {
        key: service.key,
        name: service.name,
        category: 'SERVICE',
        status: 'OFFLINE',
        host: service.host,
        port: service.port,
        responseTimeMs: Date.now() - startedAt,
        checkedAt,
        message:
          error instanceof Error ? error.message : 'Database connection failed',
      };
    }
  }

  async checkServiceHealth(key: string): Promise<HealthResult> {
    const service = await this.getService(key);

    const checkedAt = new Date();

    if (!service.enabled) {
      return {
        key: service.key,
        name: service.name,
        category: 'SERVICE',
        status: 'DISABLED',
        host: service.host,
        port: service.port,
        responseTimeMs: null,
        checkedAt,
        message: 'Service is disabled',
      };
    }

    if (service.key === 'BACKEND') {
      return {
        key: service.key,
        name: service.name,
        category: 'SERVICE',
        status: 'ONLINE',
        host: service.host,
        port: service.port,
        responseTimeMs: 0,
        checkedAt,
        message: 'Backend is running',
      };
    }

    if (service.key === 'DATABASE') {
      return this.checkDatabaseHealth(service);
    }

    const result = await this.checkTcpConnection(service.host, service.port);

    return {
      key: service.key,
      name: service.name,
      category: 'SERVICE',
      status: result.success ? 'ONLINE' : 'OFFLINE',
      host: service.host,
      port: service.port,
      responseTimeMs: result.responseTimeMs,
      checkedAt,
      message: result.message,
    };
  }

  async checkAllHealth() {
    const [devices, services] = await Promise.all([
      this.getDevices(),
      this.getServices(),
    ]);

    const deviceHealth = await Promise.all(
      devices.map((device) => this.checkDeviceHealth(device.key))
    );

    const serviceHealth = await Promise.all(
      services.map((service) => this.checkServiceHealth(service.key))
    );

    const all = [...deviceHealth, ...serviceHealth];

    const online = all.filter((item) => item.status === 'ONLINE').length;

    const offline = all.filter((item) => item.status === 'OFFLINE').length;

    const warning = all.filter((item) => item.status === 'WARNING').length;

    const disabled = all.filter((item) => item.status === 'DISABLED').length;

    let overallStatus: 'HEALTHY' | 'WARNING' | 'CRITICAL';

    if (offline > 0) {
      overallStatus = 'CRITICAL';
    } else if (warning > 0) {
      overallStatus = 'WARNING';
    } else {
      overallStatus = 'HEALTHY';
    }

    return {
      overallStatus,

      summary: {
        total: all.length,
        online,
        offline,
        warning,
        disabled,
      },

      devices: deviceHealth,
      services: serviceHealth,

      checkedAt: new Date(),
    };
  }
}
