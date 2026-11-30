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
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrinterStatusService = void 0;
const common_1 = require("@nestjs/common");
const net = __importStar(require("net"));
const printer_config_1 = require("./config/printer.config");
let PrinterStatusService = class PrinterStatusService {
    checkTcp(ip, port, timeout = 1500) {
        return new Promise((resolve) => {
            const socket = new net.Socket();
            let completed = false;
            const finish = (result) => {
                if (completed)
                    return;
                completed = true;
                socket.destroy();
                resolve(result);
            };
            socket.setTimeout(timeout);
            socket.once('connect', () => {
                finish(true);
            });
            socket.once('timeout', () => {
                finish(false);
            });
            socket.once('error', () => {
                finish(false);
            });
            socket.connect(port, ip);
        });
    }
    async getStatuses() {
        const printerDevices = [
            {
                name: 'Inward Printer',
                ...printer_config_1.PRINTERS.inward,
            },
            {
                name: 'Weighing Printer',
                ...printer_config_1.PRINTERS.weighing,
            },
            {
                name: 'Mixing Printer',
                ...printer_config_1.PRINTERS.mixing,
            },
            {
                name: 'QC Printer',
                ...printer_config_1.PRINTERS.qc,
            },
        ];
        return Promise.all(printerDevices.map(async (printer) => {
            const { name, ip, port } = printer;
            if (!ip) {
                return {
                    name,
                    type: 'PRINTER',
                    ip: '',
                    port,
                    status: 'NOT_CONFIGURED',
                };
            }
            const online = await this.checkTcp(ip, port);
            return {
                name,
                type: 'PRINTER',
                ip,
                port,
                status: online ? 'ONLINE' : 'OFFLINE',
            };
        }));
    }
};
exports.PrinterStatusService = PrinterStatusService;
exports.PrinterStatusService = PrinterStatusService = __decorate([
    (0, common_1.Injectable)()
], PrinterStatusService);
