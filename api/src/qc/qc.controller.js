"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QcController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const multer_1 = require("multer");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const client_1 = require("@prisma/client");
const qc_service_1 = require("./qc.service");
const create_qc_specification_dto_1 = require("./dto/create-qc-specification.dto");
const update_qc_specification_dto_1 = require("./dto/update-qc-specification.dto");
const scan_qc_dto_1 = require("./dto/scan-qc.dto");
const create_qc_inspection_dto_1 = require("./dto/create-qc-inspection.dto");
const save_qc_label_dto_1 = require("./dto/save-qc-label.dto");
const create_retest_audit_dto_1 = require("./dto/create-retest-audit.dto");
const save_specification_draft_dto_1 = require("./dto/save-specification-draft.dto");
const save_qc_release_info_dto_1 = require("./dto/save-qc-release-info.dto");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const current_user_decorator_1 = require("../auth/current-user.decorator");
let QcController = class QcController {
    constructor(qcService) {
        this.qcService = qcService;
    }
    createSpecification(dto) {
        return this.qcService.createSpecification(dto);
    }
    getAllSpecifications() {
        return this.qcService.findAllSpecifications();
    }
    getSpecification(id) {
        return this.qcService.findSpecification(id);
    }
    updateSpecification(id, dto) {
        return this.qcService.updateSpecification(id, dto);
    }
    deleteSpecification(id) {
        return this.qcService.deleteSpecification(id);
    }
    scanQr(dto) {
        return this.qcService.scanQr(dto);
    }
    scanQrForBatchDisposition(dto) {
        return this.qcService.scanQrForBatchDisposition(dto.qrId);
    }
    findAllInspections() {
        return this.qcService.findAllInspections();
    }
    findInspectionById(id) {
        return this.qcService.findInspectionById(id);
    }
    createInspection(dto, user) {
        return this.qcService.createInspection(dto, user.id);
    }
    saveSpecificationDraft(dto, user) {
        return this.qcService.saveSpecificationDraft(dto, user.id);
    }
    getRetestLimit() {
        return this.qcService.findRetestLimit();
    }
    saveLabelInfo(dto, user) {
        return this.qcService.saveLabelInfo(dto, user.id);
    }
    getLabelInfo(finalBatchId) {
        return this.qcService.findLabelInfo(finalBatchId);
    }
    createRetestAudit(dto, user) {
        return this.qcService.createRetestAudit(dto, user.id);
    }
    getRetestAudit(inspectionId) {
        return this.qcService.findRetestAudit(inspectionId);
    }
    saveReleaseInfo(dto, user) {
        return this.qcService.saveReleaseInfo(dto, user.id);
    }
    getReleaseInfo(finalBatchId) {
        return this.qcService.findReleaseInfo(finalBatchId);
    }
    uploadFile(file) {
        if (!file) {
            throw new common_1.BadRequestException('No file provided or file upload failed.');
        }
        return {
            fileName: file.originalname,
            filePath: file.path,
            fileSize: file.size,
            mimeType: file.mimetype,
        };
    }
};
exports.QcController = QcController;
__decorate([
    (0, common_1.Post)('specification'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_qc_specification_dto_1.CreateQcSpecificationDto]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "createSpecification", null);
__decorate([
    (0, common_1.Get)('specification'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], QcController.prototype, "getAllSpecifications", null);
__decorate([
    (0, common_1.Get)('specification/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "getSpecification", null);
__decorate([
    (0, common_1.Patch)('specification/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, update_qc_specification_dto_1.UpdateQcSpecificationDto]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "updateSpecification", null);
__decorate([
    (0, common_1.Delete)('specification/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "deleteSpecification", null);
__decorate([
    (0, common_1.Post)('scan'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [scan_qc_dto_1.ScanQcDto]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "scanQr", null);
__decorate([
    (0, common_1.Post)('scan/batch-disposition'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [scan_qc_dto_1.ScanQcDto]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "scanQrForBatchDisposition", null);
__decorate([
    (0, common_1.Get)('inspection'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], QcController.prototype, "findAllInspections", null);
__decorate([
    (0, common_1.Get)('inspection/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "findInspectionById", null);
__decorate([
    (0, common_1.Post)('inspection'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_qc_inspection_dto_1.CreateQcInspectionDto, Object]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "createInspection", null);
__decorate([
    (0, common_1.Post)('specification-draft'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [save_specification_draft_dto_1.SaveQcSpecificationDraftDto, Object]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "saveSpecificationDraft", null);
__decorate([
    (0, common_1.Get)('retest-limit'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], QcController.prototype, "getRetestLimit", null);
__decorate([
    (0, common_1.Post)('label-info'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [save_qc_label_dto_1.SaveQcLabelInfoDto, Object]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "saveLabelInfo", null);
__decorate([
    (0, common_1.Get)('label-info/:finalBatchId'),
    __param(0, (0, common_1.Param)('finalBatchId', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "getLabelInfo", null);
__decorate([
    (0, common_1.Post)('retest-audit'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_retest_audit_dto_1.CreateRetestAuditDto, Object]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "createRetestAudit", null);
__decorate([
    (0, common_1.Get)('retest-audit/:inspectionId'),
    __param(0, (0, common_1.Param)('inspectionId', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "getRetestAudit", null);
__decorate([
    (0, common_1.Post)('release-info'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [save_qc_release_info_dto_1.SaveQcReleaseInfoDto, Object]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "saveReleaseInfo", null);
__decorate([
    (0, common_1.Get)('release-info/:finalBatchId'),
    __param(0, (0, common_1.Param)('finalBatchId', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "getReleaseInfo", null);
__decorate([
    (0, common_1.Post)('upload'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.diskStorage)({
            destination: (req, file, cb) => {
                const uploadDir = './uploads/qc';
                if (!fs.existsSync(uploadDir)) {
                    fs.mkdirSync(uploadDir, { recursive: true });
                }
                cb(null, uploadDir);
            },
            filename: (req, file, cb) => {
                const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
                const ext = path.extname(file.originalname);
                const baseName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
                cb(null, `${baseName}-${uniqueSuffix}${ext}`);
            },
        }),
        limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
        fileFilter: (req, file, cb) => {
            const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
            if (!allowedMimes.includes(file.mimetype)) {
                return cb(new common_1.BadRequestException('Only PDF, JPG, and PNG files are allowed.'), false);
            }
            cb(null, true);
        },
    })),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], QcController.prototype, "uploadFile", null);
exports.QcController = QcController = __decorate([
    (0, common_1.Controller)('qc'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.UserRole.QUALITY_CONTROL, client_1.UserRole.RUBBER_TECHNOLOGIST),
    __metadata("design:paramtypes", [qc_service_1.QcService])
], QcController);
