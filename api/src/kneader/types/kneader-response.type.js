"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KneaderResult = void 0;
var KneaderResult;
(function (KneaderResult) {
    KneaderResult["VALID"] = "VALID";
    KneaderResult["WRONG_SEQUENCE"] = "WRONG_SEQUENCE";
    KneaderResult["WRONG_RECIPE"] = "WRONG_RECIPE";
    KneaderResult["WRONG_BATCH"] = "WRONG_BATCH";
    KneaderResult["WEIGH_NOT_DONE"] = "WEIGH_NOT_DONE";
    KneaderResult["WRONG_STAGE"] = "WRONG_STAGE";
    KneaderResult["PROCESS_ALREADY_DONE"] = "PROCESS_ALREADY_DONE";
    KneaderResult["WRONG_QR"] = "WRONG_QR";
    KneaderResult["DUPLICATE_SCAN"] = "DUPLICATE_SCAN";
})(KneaderResult || (exports.KneaderResult = KneaderResult = {}));
