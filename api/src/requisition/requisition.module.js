"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequisitionModule = void 0;
const common_1 = require("@nestjs/common");
const requisition_service_1 = require("./requisition.service");
const requisition_controller_1 = require("./requisition.controller");
const prisma_service_1 = require("../prisma/prisma.service");
const activity_log_module_1 = require("../activity-log/activity-log.module");
const outward_module_1 = require("../outward/outward.module");
const notification_module_1 = require("../notification/notification.module");
let RequisitionModule = class RequisitionModule {
};
exports.RequisitionModule = RequisitionModule;
exports.RequisitionModule = RequisitionModule = __decorate([
    (0, common_1.Module)({
        controllers: [requisition_controller_1.RequisitionController],
        providers: [requisition_service_1.RequisitionService, prisma_service_1.PrismaService],
        imports: [activity_log_module_1.ActivityLogModule, outward_module_1.OutwardModule, notification_module_1.NotificationModule],
        exports: [requisition_service_1.RequisitionService],
    })
], RequisitionModule);
