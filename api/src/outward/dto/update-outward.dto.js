"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdateOutwardDto = void 0;
const mapped_types_1 = require("@nestjs/mapped-types");
const create_outward_dto_1 = require("./create-outward.dto");
class UpdateOutwardDto extends (0, mapped_types_1.PartialType)(create_outward_dto_1.CreateOutwardDto) {
}
exports.UpdateOutwardDto = UpdateOutwardDto;
