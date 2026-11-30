"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SystemConfigService = void 0;
const common_1 = require("@nestjs/common");
const net = __importStar(require("net"));
const prisma_service_1 = require("../prisma/prisma.service");
let SystemConfigService = class SystemConfigService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getDevices() {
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
    async getDevice(key) {
        const device = await this.prisma.systemDevice.findUnique({
            where: {
                key,
            },
        });
        if (!device) {
            throw new common_1.NotFoundException('System device not found');
        }
        return device;
    }
    async updateDevice(key, dto) {
        await this.getDevice(key);
        return this.prisma.systemDevice.update({
            where: {
                key,
            },
            data: dto,
        });
    }
    async getServices() {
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
    async getService(key) {
        const service = await this.prisma.systemService.findUnique({
            where: {
                key,
            },
        });
        if (!service) {
            throw new common_1.NotFoundException('System service not found');
        }
        return service;
    }
    async updateService(key, dto) {
        await this.getService(key);
        return this.prisma.systemService.update({
            where: {
                key,
            },
            data: dto,
        });
    }
    async getSettings() {
        return this.prisma.systemSetting.findMany({
            orderBy: {
                key: 'asc',
            },
        });
    }
    async updateSetting(key, dto) {
        const setting = await this.prisma.systemSetting.findUnique({
            where: {
                key,
            },
        });
        if (!setting) {
            throw new common_1.NotFoundException('System setting not found');
        }
        return this.prisma.systemSetting.update({
            where: {
                key,
            },
            data: dto,
        });
    }
    checkTcpConnection(host, port, timeout = 3000) {
        return new Promise((resolve) => {
            const socket = new net.Socket();
            const startedAt = Date.now();
            let finished = false;
            const finish = (success, message) => {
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
    async checkDeviceHealth(key) {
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
    async checkDatabaseHealth(service) {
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
            await this.prisma.$queryRaw `SELECT 1`;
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
        }
        catch (error) {
            return {
                key: service.key,
                name: service.name,
                category: 'SERVICE',
                status: 'OFFLINE',
                host: service.host,
                port: service.port,
                responseTimeMs: Date.now() - startedAt,
                checkedAt,
                message: error instanceof Error ? error.message : 'Database connection failed',
            };
        }
    }
    async checkServiceHealth(key) {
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
        const deviceHealth = await Promise.all(devices.map((device) => this.checkDeviceHealth(device.key)));
        const serviceHealth = await Promise.all(services.map((service) => this.checkServiceHealth(service.key)));
        const all = [...deviceHealth, ...serviceHealth];
        const online = all.filter((item) => item.status === 'ONLINE').length;
        const offline = all.filter((item) => item.status === 'OFFLINE').length;
        const warning = all.filter((item) => item.status === 'WARNING').length;
        const disabled = all.filter((item) => item.status === 'DISABLED').length;
        let overallStatus;
        if (offline > 0) {
            overallStatus = 'CRITICAL';
        }
        else if (warning > 0) {
            overallStatus = 'WARNING';
        }
        else {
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
};
exports.SystemConfigService = SystemConfigService;
exports.SystemConfigService = SystemConfigService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SystemConfigService);
