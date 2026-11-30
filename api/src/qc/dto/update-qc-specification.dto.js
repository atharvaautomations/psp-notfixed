"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdateQcSpecificationDto = void 0;
const mapped_types_1 = require("@nestjs/mapped-types");
const create_qc_specification_dto_1 = require("./create-qc-specification.dto");
class UpdateQcSpecificationDto extends (0, mapped_types_1.PartialType)(create_qc_specification_dto_1.CreateQcSpecificationDto) {
}
exports.UpdateQcSpecificationDto = UpdateQcSpecificationDto;
