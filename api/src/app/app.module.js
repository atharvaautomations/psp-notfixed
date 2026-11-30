"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const prisma_module_1 = require("../prisma/prisma.module");
const inward_module_1 = require("../inward/inward.module");
const outward_module_1 = require("../outward/outward.module");
const ingredients_module_1 = require("../ingredients/ingredients.module");
const bins_module_1 = require("../bins/bins.module");
const production_module_1 = require("../production/production.module");
const recipe_module_1 = require("../recipe/recipe.module");
const printer_module_1 = require("../printer/printer.module");
const execution_module_1 = require("../execution/execution.module");
const scanner_module_1 = require("../scanner/scanner.module");
const weighing_module_1 = require("../bulk-weighing/weighing.module");
const kneader_module_1 = require("../kneader/kneader.module");
const mixing_module_1 = require("../mixing/mixing.module");
const qc_module_1 = require("../qc/qc.module");
const auth_module_1 = require("../auth/auth.module");
const users_module_1 = require("../users/users.module");
const system_config_module_1 = require("../system-config/system-config.module");
const inventory_module_1 = require("../inventory/inventory.module");
const qr_preview_module_1 = require("../qr-preview/qr-preview.module");
const system_status_module_1 = require("../system-status/system-status.module");
const scheduling_module_1 = require("../scheduling/scheduling.module");
const notification_module_1 = require("../notification/notification.module");
const activity_log_module_1 = require("../activity-log/activity-log.module");
const requisition_module_1 = require("../requisition/requisition.module");
const alert_module_1 = require("../alerts/alert.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            prisma_module_1.PrismaModule,
            activity_log_module_1.ActivityLogModule,
            requisition_module_1.RequisitionModule,
            alert_module_1.AlertModule,
            inward_module_1.InwardModule,
            outward_module_1.OutwardModule,
            ingredients_module_1.IngredientsModule,
            bins_module_1.BinsModule,
            production_module_1.ProductionModule,
            recipe_module_1.RecipeModule,
            printer_module_1.PrinterModule,
            execution_module_1.ExecutionModule,
            scanner_module_1.ScannerModule,
            weighing_module_1.WeighingModule,
            kneader_module_1.KneaderModule,
            mixing_module_1.MixingModule,
            qc_module_1.QcModule,
            auth_module_1.AuthModule,
            users_module_1.UsersModule,
            system_config_module_1.SystemConfigModule,
            inventory_module_1.InventoryModule,
            qr_preview_module_1.QrPreviewModule,
            system_status_module_1.SystemStatusModule,
            scheduling_module_1.SchedulingModule,
            notification_module_1.NotificationModule,
        ],
    })
], AppModule);
