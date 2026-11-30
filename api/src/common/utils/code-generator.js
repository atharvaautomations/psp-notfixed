"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateExecutionCode = generateExecutionCode;
exports.generateBulkQrId = generateBulkQrId;
function generateExecutionCode(sequence) {
    return `EXE-${String(sequence).padStart(6, '0')}`;
}
function generateBulkQrId(executionCode, batchNumber, plcIngredientIndex) {
    return `BW-${executionCode}-B${String(batchNumber).padStart(2, '0')}-I${String(plcIngredientIndex).padStart(2, '0')}`;
}
