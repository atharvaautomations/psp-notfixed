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
exports.CreateQcInspectionDto = exports.CorrectiveActionInputDto = exports.QcInspectionParameterInputDto = exports.QcInspectionFileInputDto = void 0;
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const client_1 = require("@prisma/client");
class QcInspectionFileInputDto {
}
exports.QcInspectionFileInputDto = QcInspectionFileInputDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcInspectionFileInputDto.prototype, "fileName", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcInspectionFileInputDto.prototype, "filePath", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], QcInspectionFileInputDto.prototype, "fileSize", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcInspectionFileInputDto.prototype, "mimeType", void 0);
class QcInspectionParameterInputDto {
}
exports.QcInspectionParameterInputDto = QcInspectionParameterInputDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], QcInspectionParameterInputDto.prototype, "batchSpecificationParameterId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcInspectionParameterInputDto.prototype, "actualValue", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.QcParameterResult),
    __metadata("design:type", String)
], QcInspectionParameterInputDto.prototype, "result", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcInspectionParameterInputDto.prototype, "observations", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], QcInspectionParameterInputDto.prototype, "isEnabled", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcInspectionParameterInputDto.prototype, "testMethod", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcInspectionParameterInputDto.prototype, "unit", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", Object)
], QcInspectionParameterInputDto.prototype, "specificationText", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], QcInspectionParameterInputDto.prototype, "targetValue", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], QcInspectionParameterInputDto.prototype, "tolerance", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", Object)
], QcInspectionParameterInputDto.prototype, "toleranceType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => QcInspectionFileInputDto),
    (0, class_validator_1.IsArray)(),
    __metadata("design:type", Array)
], QcInspectionParameterInputDto.prototype, "files", void 0);
class CorrectiveActionInputDto {
}
exports.CorrectiveActionInputDto = CorrectiveActionInputDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CorrectiveActionInputDto.prototype, "stage", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CorrectiveActionInputDto.prototype, "deviation", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CorrectiveActionInputDto.prototype, "reason", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CorrectiveActionInputDto.prototype, "actionTaken", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CorrectiveActionInputDto.prototype, "approvedBy", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CorrectiveActionInputDto.prototype, "dateTime", void 0);
class CreateQcInspectionDto {
}
exports.CreateQcInspectionDto = CreateQcInspectionDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], CreateQcInspectionDto.prototype, "finalBatchId", void 0);
__decorate([
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => QcInspectionParameterInputDto),
    (0, class_validator_1.IsArray)(),
    __metadata("design:type", Array)
], CreateQcInspectionDto.prototype, "parameters", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateQcInspectionDto.prototype, "remarks", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], CreateQcInspectionDto.prototype, "inspectionId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => CorrectiveActionInputDto),
    __metadata("design:type", CorrectiveActionInputDto)
], CreateQcInspectionDto.prototype, "correctiveAction", void 0);
