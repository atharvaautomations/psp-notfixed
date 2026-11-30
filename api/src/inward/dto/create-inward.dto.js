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
exports.CreateInwardDto = exports.UnitType = void 0;
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const emptyStringToUndefined = ({ value }) => typeof value === 'string' && value.trim() === '' ? undefined : value;
var UnitType;
(function (UnitType) {
    UnitType["KG"] = "KG";
    UnitType["GRAM"] = "GRAM";
    UnitType["LITRE"] = "LITRE";
    UnitType["ML"] = "ML";
    UnitType["NOS"] = "NOS";
})(UnitType || (exports.UnitType = UnitType = {}));
class CreateInwardDto {
}
exports.CreateInwardDto = CreateInwardDto;
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => value?.trim()),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "materialName", void 0);
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => value?.trim()),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "materialNumber", void 0);
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => value?.trim()),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "supplierName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value?.trim()),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "batchNumber", void 0);
__decorate([
    (0, class_transformer_1.Transform)(emptyStringToUndefined),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "batchDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value?.trim()),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "grnNumber", void 0);
__decorate([
    (0, class_transformer_1.Transform)(emptyStringToUndefined),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "grnDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "shelfLife", void 0);
__decorate([
    (0, class_transformer_1.Transform)(emptyStringToUndefined),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "qcDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value?.trim()),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "supplierInvoiceNumber", void 0);
__decorate([
    (0, class_transformer_1.Transform)(emptyStringToUndefined),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "invoiceDate", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(UnitType),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "unit", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.IsPositive)(),
    __metadata("design:type", Number)
], CreateInwardDto.prototype, "quantity", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.IsPositive)(),
    __metadata("design:type", Number)
], CreateInwardDto.prototype, "bagWeight", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === true || value === 'true'),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateInwardDto.prototype, "storedAsWhole", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "mfgDate", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "expDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInwardDto.prototype, "status", void 0);
