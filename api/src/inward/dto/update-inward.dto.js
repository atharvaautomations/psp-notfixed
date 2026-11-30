"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdateInwardDto = void 0;
const mapped_types_1 = require("@nestjs/mapped-types");
const create_inward_dto_1 = require("./create-inward.dto");
class UpdateInwardDto extends (0, mapped_types_1.PartialType)(create_inward_dto_1.CreateInwardDto) {
}
exports.UpdateInwardDto = UpdateInwardDto;
