"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QrPreviewModule = void 0;
const common_1 = require("@nestjs/common");
const qr_preview_controller_1 = require("./qr-preview.controller");
const qr_preview_service_1 = require("./qr-preview.service");
let QrPreviewModule = class QrPreviewModule {
};
exports.QrPreviewModule = QrPreviewModule;
exports.QrPreviewModule = QrPreviewModule = __decorate([
    (0, common_1.Module)({
        controllers: [qr_preview_controller_1.QrPreviewController],
        providers: [qr_preview_service_1.QrPreviewService],
    })
], QrPreviewModule);
