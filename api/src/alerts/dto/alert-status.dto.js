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
exports.GenerateAlertsDto = exports.UpdateAlertStatusDto = exports.AlertType = exports.AlertStatus = void 0;
const class_validator_1 = require("class-validator");
var AlertStatus;
(function (AlertStatus) {
    AlertStatus["ACTIVE"] = "Active";
    AlertStatus["CLEARED"] = "Cleared";
})(AlertStatus || (exports.AlertStatus = AlertStatus = {}));
var AlertType;
(function (AlertType) {
    AlertType["MIN_STOCK"] = "MIN_STOCK";
    AlertType["EXPIRY"] = "EXPIRY";
})(AlertType || (exports.AlertType = AlertType = {}));
class UpdateAlertStatusDto {
}
exports.UpdateAlertStatusDto = UpdateAlertStatusDto;
__decorate([
    (0, class_validator_1.IsEnum)(AlertStatus),
    __metadata("design:type", String)
], UpdateAlertStatusDto.prototype, "status", void 0);
class GenerateAlertsDto {
}
exports.GenerateAlertsDto = GenerateAlertsDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], GenerateAlertsDto.prototype, "unit", void 0);
