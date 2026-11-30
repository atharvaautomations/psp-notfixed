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
exports.SaveQcSpecificationDraftDto = exports.QcSpecificationDraftParameterDto = void 0;
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
class QcSpecificationDraftParameterDto {
}
exports.QcSpecificationDraftParameterDto = QcSpecificationDraftParameterDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], QcSpecificationDraftParameterDto.prototype, "batchSpecificationParameterId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcSpecificationDraftParameterDto.prototype, "testMethod", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QcSpecificationDraftParameterDto.prototype, "unit", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Object)
], QcSpecificationDraftParameterDto.prototype, "targetValue", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Object)
], QcSpecificationDraftParameterDto.prototype, "tolerance", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", Object)
], QcSpecificationDraftParameterDto.prototype, "toleranceType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", Object)
], QcSpecificationDraftParameterDto.prototype, "specificationText", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], QcSpecificationDraftParameterDto.prototype, "isEnabled", void 0);
class SaveQcSpecificationDraftDto {
}
exports.SaveQcSpecificationDraftDto = SaveQcSpecificationDraftDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], SaveQcSpecificationDraftDto.prototype, "finalBatchId", void 0);
__decorate([
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => QcSpecificationDraftParameterDto),
    (0, class_validator_1.IsArray)(),
    __metadata("design:type", Array)
], SaveQcSpecificationDraftDto.prototype, "parameters", void 0);
