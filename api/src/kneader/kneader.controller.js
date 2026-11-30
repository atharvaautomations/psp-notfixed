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
exports.KneaderController = void 0;
const common_1 = require("@nestjs/common");
const kneader_service_1 = require("./kneader.service");
const scan_kneader_dto_1 = require("./dto/scan-kneader.dto");
const recipe_written_dto_1 = require("./dto/recipe-written.dto");
let KneaderController = class KneaderController {
    constructor(kneaderService) {
        this.kneaderService = kneaderService;
    }
    scan(dto) {
        return this.kneaderService.scan(dto);
    }
    completeStage(dto) {
        return this.kneaderService.completeStage(dto);
    }
    recipeWritten(dto) {
        return this.kneaderService.recipeWritten(dto);
    }
};
exports.KneaderController = KneaderController;
__decorate([
    (0, common_1.Post)('scan'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [scan_kneader_dto_1.ScanKneaderDto]),
    __metadata("design:returntype", void 0)
], KneaderController.prototype, "scan", null);
__decorate([
    (0, common_1.Post)('stage-complete'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [scan_kneader_dto_1.CompleteStageDto]),
    __metadata("design:returntype", void 0)
], KneaderController.prototype, "completeStage", null);
__decorate([
    (0, common_1.Post)('recipe-written'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [recipe_written_dto_1.RecipeWrittenDto]),
    __metadata("design:returntype", void 0)
], KneaderController.prototype, "recipeWritten", null);
exports.KneaderController = KneaderController = __decorate([
    (0, common_1.Controller)('kneader'),
    __metadata("design:paramtypes", [kneader_service_1.KneaderService])
], KneaderController);
