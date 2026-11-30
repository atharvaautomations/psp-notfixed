"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MixingResult = void 0;
var MixingResult;
(function (MixingResult) {
    MixingResult["VALID"] = "VALID";
    MixingResult["MASTER_BATCH_NOT_FOUND"] = "MASTER_BATCH_NOT_FOUND";
    MixingResult["MASTER_BATCH_ALREADY_USED"] = "MASTER_BATCH_ALREADY_USED";
    MixingResult["MASTER_BATCH_NOT_ELIGIBLE"] = "MASTER_BATCH_NOT_ELIGIBLE";
    MixingResult["WRONG_QR"] = "WRONG_QR";
    MixingResult["WRONG_RECIPE"] = "WRONG_RECIPE";
    MixingResult["WRONG_BATCH"] = "WRONG_BATCH";
    MixingResult["WRONG_STAGE"] = "WRONG_STAGE";
    MixingResult["PROCESS_ALREADY_DONE"] = "PROCESS_ALREADY_DONE";
    MixingResult["DUPLICATE_SCAN"] = "DUPLICATE_SCAN";
    MixingResult["WEIGH_NOT_DONE"] = "WEIGH_NOT_DONE";
})(MixingResult || (exports.MixingResult = MixingResult = {}));
