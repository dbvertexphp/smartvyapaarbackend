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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminParityController = void 0;
const common_1 = require("@nestjs/common");
const auth_guard_1 = require("../../auth/auth.guard");
const permissions_guard_1 = require("../../auth/permissions.guard");
const permissions_decorator_1 = require("../../auth/permissions.decorator");
const admin_parity_service_1 = require("./admin-parity.service");
const admin_parity_dto_1 = require("../dto/admin-parity.dto");
let AdminParityController = class AdminParityController {
    parity;
    constructor(parity) {
        this.parity = parity;
    }
    listCancelReasons(userType) {
        return this.parity.listCancelReasons(userType);
    }
    createCancelReason(dto) {
        return this.parity.createCancelReason(dto);
    }
    updateCancelReason(id, dto) {
        return this.parity.updateCancelReason(id, dto);
    }
    toggleCancelReason(id, dto) {
        return this.parity.toggleCancelReason(id, dto.status);
    }
    deleteCancelReason(id) {
        return this.parity.deleteCancelReason(id);
    }
    listLanguages() {
        return this.parity.listLanguages();
    }
    addLanguage(dto) {
        return this.parity.addLanguage(dto);
    }
    toggleLanguage(code, dto) {
        return this.parity.toggleLanguageStatus(code, dto.status);
    }
    setDefaultLanguage(code) {
        return this.parity.setDefaultLanguage(code);
    }
    deleteLanguage(code) {
        return this.parity.deleteLanguage(code);
    }
    listSmsConfigs() {
        return this.parity.listSmsConfigs();
    }
    updateSmsConfig(dto) {
        return this.parity.updateSmsConfig(dto);
    }
    getExternalConfig() {
        return this.parity.getExternalConfig();
    }
    saveExternalConfig(dto) {
        return this.parity.saveExternalConfig(dto);
    }
    listParcelOrders(status, search, zoneId, page = '1', limit = '20') {
        return this.parity.listParcelOrders(status, search, zoneId, Number(page), Number(limit));
    }
    listParcelInstructions() {
        return this.parity.listParcelInstructions();
    }
    createParcelInstruction(dto) {
        return this.parity.createParcelInstruction(dto);
    }
    toggleParcelInstruction(id, dto) {
        return this.parity.toggleParcelInstruction(id, dto.status);
    }
    deleteParcelInstruction(id) {
        return this.parity.deleteParcelInstruction(id);
    }
    generateStoreDisbursement() {
        return this.parity.generateStoreDisbursement();
    }
    generateDmDisbursement() {
        return this.parity.generateDmDisbursement();
    }
    updateDisbursementStatus(id, status) {
        return this.parity.updateDisbursementStatus(id, status);
    }
    decideWithdraw(id, dto) {
        return this.parity.decideWithdrawRequest(id, dto);
    }
    listAutomatedMessages() {
        return this.parity.listAutomatedMessages();
    }
    createAutomatedMessage(dto) {
        return this.parity.createAutomatedMessage(dto);
    }
    toggleAutomatedMessage(id, dto) {
        return this.parity.toggleAutomatedMessage(id, dto.status);
    }
    deleteAutomatedMessage(id) {
        return this.parity.deleteAutomatedMessage(id);
    }
    getCleanableTables() {
        return this.parity.getCleanableTables();
    }
    cleanDatabase(dto) {
        return this.parity.cleanSelectedTables(dto.tables);
    }
};
exports.AdminParityController = AdminParityController;
__decorate([
    (0, common_1.Get)('order-cancel-reason/list'),
    (0, permissions_decorator_1.RequirePermissions)('settings', 'order'),
    __param(0, (0, common_1.Query)('user_type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "listCancelReasons", null);
__decorate([
    (0, common_1.Post)('order-cancel-reason/store'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_parity_dto_1.CreateCancelReasonDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "createCancelReason", null);
__decorate([
    (0, common_1.Put)('order-cancel-reason/update/:id'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_parity_dto_1.UpdateCancelReasonDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "updateCancelReason", null);
__decorate([
    (0, common_1.Patch)('order-cancel-reason/status/:id'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_parity_dto_1.ToggleStatusDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "toggleCancelReason", null);
__decorate([
    (0, common_1.Delete)('order-cancel-reason/delete/:id'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "deleteCancelReason", null);
__decorate([
    (0, common_1.Get)('business-settings/language/list'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "listLanguages", null);
__decorate([
    (0, common_1.Post)('business-settings/language/add'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_parity_dto_1.AddLanguageDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "addLanguage", null);
__decorate([
    (0, common_1.Patch)('business-settings/language/status/:code'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Param)('code')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_parity_dto_1.ToggleStatusDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "toggleLanguage", null);
__decorate([
    (0, common_1.Patch)('business-settings/language/default/:code'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Param)('code')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "setDefaultLanguage", null);
__decorate([
    (0, common_1.Delete)('business-settings/language/delete/:code'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Param)('code')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "deleteLanguage", null);
__decorate([
    (0, common_1.Get)('business-settings/sms-module'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "listSmsConfigs", null);
__decorate([
    (0, common_1.Post)('business-settings/sms-module'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_parity_dto_1.UpdateSmsConfigDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "updateSmsConfig", null);
__decorate([
    (0, common_1.Get)('business-settings/external-configuration'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "getExternalConfig", null);
__decorate([
    (0, common_1.Post)('business-settings/external-configuration'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_parity_dto_1.UpdateExternalConfigDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "saveExternalConfig", null);
__decorate([
    (0, common_1.Get)('parcel/orders/:status'),
    (0, permissions_decorator_1.RequirePermissions)('parcel', 'order'),
    __param(0, (0, common_1.Param)('status')),
    __param(1, (0, common_1.Query)('search')),
    __param(2, (0, common_1.Query)('zone_id')),
    __param(3, (0, common_1.Query)('page')),
    __param(4, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "listParcelOrders", null);
__decorate([
    (0, common_1.Get)('parcel/instructions'),
    (0, permissions_decorator_1.RequirePermissions)('parcel', 'settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "listParcelInstructions", null);
__decorate([
    (0, common_1.Post)('parcel/instructions'),
    (0, permissions_decorator_1.RequirePermissions)('parcel', 'settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_parity_dto_1.CreateParcelInstructionDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "createParcelInstruction", null);
__decorate([
    (0, common_1.Patch)('parcel/instructions/:id/status'),
    (0, permissions_decorator_1.RequirePermissions)('parcel', 'settings'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_parity_dto_1.ToggleStatusDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "toggleParcelInstruction", null);
__decorate([
    (0, common_1.Delete)('parcel/instructions/:id'),
    (0, permissions_decorator_1.RequirePermissions)('parcel', 'settings'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "deleteParcelInstruction", null);
__decorate([
    (0, common_1.Post)('transactions/store-disbursement/generate'),
    (0, permissions_decorator_1.RequirePermissions)('store'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "generateStoreDisbursement", null);
__decorate([
    (0, common_1.Post)('transactions/dm-disbursement/generate'),
    (0, permissions_decorator_1.RequirePermissions)('deliveryman'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "generateDmDisbursement", null);
__decorate([
    (0, common_1.Patch)('transactions/disbursement/:id/status'),
    (0, permissions_decorator_1.RequirePermissions)('store', 'deliveryman'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "updateDisbursementStatus", null);
__decorate([
    (0, common_1.Patch)('transactions/store/withdraw/:id'),
    (0, permissions_decorator_1.RequirePermissions)('withdraw_list'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_parity_dto_1.WithdrawDecisionDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "decideWithdraw", null);
__decorate([
    (0, common_1.Get)('business-settings/automated-messages'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "listAutomatedMessages", null);
__decorate([
    (0, common_1.Post)('business-settings/automated-messages'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_parity_dto_1.CreateAutomatedMessageDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "createAutomatedMessage", null);
__decorate([
    (0, common_1.Patch)('business-settings/automated-messages/:id/status'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_parity_dto_1.ToggleStatusDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "toggleAutomatedMessage", null);
__decorate([
    (0, common_1.Delete)('business-settings/automated-messages/:id'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "deleteAutomatedMessage", null);
__decorate([
    (0, common_1.Get)('business-settings/db-clean/tables'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "getCleanableTables", null);
__decorate([
    (0, common_1.Post)('business-settings/db-clean'),
    (0, permissions_decorator_1.RequirePermissions)('settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_parity_dto_1.CleanDatabaseDto]),
    __metadata("design:returntype", void 0)
], AdminParityController.prototype, "cleanDatabase", null);
exports.AdminParityController = AdminParityController = __decorate([
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, permissions_guard_1.PermissionsGuard),
    (0, common_1.Controller)('admin'),
    __metadata("design:paramtypes", [admin_parity_service_1.AdminParityService])
], AdminParityController);
//# sourceMappingURL=admin-parity.controller.js.map