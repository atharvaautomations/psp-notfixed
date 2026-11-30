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
exports.PrinterStatusService = void 0;
const common_1 = require("@nestjs/common");
const tsc_printer_client_1 = require("../transport/tsc-printer.client");
const printer_config_1 = require("../config/printer.config");
let PrinterStatusService = class PrinterStatusService {
    constructor(tscPrinterClient) {
        this.tscPrinterClient = tscPrinterClient;
    }
    async testConnection() {
        try {
            const printer = printer_config_1.PRINTERS.inward;
            console.log(`Testing connection to ${printer.ip}:${printer.port}...`);
            // Send a simple test print
            const testTSPL = [
                'SIZE 100 mm, 50 mm',
                'CLS',
                'TEXT 100,100,"3",0,1,1,"CONNECTION TEST"',
                'TEXT 100,150,"3",0,1,1,"' + new Date().toLocaleTimeString() + '"',
                'PRINT 1',
                '',
            ].join('\r\n');
            await this.tscPrinterClient.send(printer.ip, printer.port, testTSPL);
            console.log('Test print sent successfully');
            return true;
        }
        catch (error) {
            console.error('Printer test failed:', error);
            return false;
        }
    }
    async getStatus() {
        const printer = printer_config_1.PRINTERS.inward;
        try {
            // Test network connection
            const isConnected = await this.tscPrinterClient.testNetworkConnection(printer.ip, printer.port);
            return {
                connected: isConnected,
                ready: isConnected,
                networkInfo: { ip: printer.ip, port: printer.port },
            };
        }
        catch (error) {
            return {
                connected: false,
                ready: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                networkInfo: { ip: printer.ip, port: printer.port },
            };
        }
    }
    async getNetworkInfo() {
        const printer = printer_config_1.PRINTERS.inward;
        return printer;
    }
};
exports.PrinterStatusService = PrinterStatusService;
exports.PrinterStatusService = PrinterStatusService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [tsc_printer_client_1.TscPrinterClient])
], PrinterStatusService);
