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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MixingController = void 0;
const common_1 = require("@nestjs/common");
const mixing_service_1 = require("./mixing.service");
const scan_master_batch_dto_1 = require("./dto/scan-master-batch.dto");
const scan_ingredient_dto_1 = require("./dto/scan-ingredient.dto");
const complete_stage_dto_1 = require("./dto/complete-stage.dto");
const set_expiry_date_dto_1 = require("./dto/set-expiry-date.dto");
let MixingController = class MixingController {
    constructor(mixingService) {
        this.mixingService = mixingService;
    }
    scanMasterBatch(dto) {
        return this.mixingService.scanMasterBatch(dto);
    }
    scanIngredient(dto) {
        return this.mixingService.scanIngredient(dto);
    }
    completeStage(dto) {
        return this.mixingService.completeStage(dto);
    }
    recipeWritten(dto) {
        return this.mixingService.recipeWritten(dto.executionBatchId);
    }
    setFinalBatchExpiryDate(id, dto) {
        return this.mixingService.setFinalBatchExpiryDate(id, dto.daysAfterCompletion, dto.explicitExpiryDate);
    }
};
exports.MixingController = MixingController;
__decorate([
    (0, common_1.Post)('scan-master-batch'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [scan_master_batch_dto_1.ScanMasterBatchDto]),
    __metadata("design:returntype", void 0)
], MixingController.prototype, "scanMasterBatch", null);
__decorate([
    (0, common_1.Post)('scan-ingredient'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [scan_ingredient_dto_1.ScanIngredientDto]),
    __metadata("design:returntype", void 0)
], MixingController.prototype, "scanIngredient", null);
__decorate([
    (0, common_1.Post)('stage-complete'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [complete_stage_dto_1.CompleteStageDto]),
    __metadata("design:returntype", void 0)
], MixingController.prototype, "completeStage", null);
__decorate([
    (0, common_1.Post)('recipe-written'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [complete_stage_dto_1.CompleteStageDto]),
    __metadata("design:returntype", void 0)
], MixingController.prototype, "recipeWritten", null);
__decorate([
    (0, common_1.Post)('final-batch/:id/set-expiry'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, set_expiry_date_dto_1.SetExpiryDateDto]),
    __metadata("design:returntype", void 0)
], MixingController.prototype, "setFinalBatchExpiryDate", null);
exports.MixingController = MixingController = __decorate([
    (0, common_1.Controller)('mixing'),
    __metadata("design:paramtypes", [mixing_service_1.MixingService])
], MixingController);
