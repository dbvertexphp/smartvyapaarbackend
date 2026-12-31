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
exports.ToggleBoolDto = exports.ToggleStatusDto = exports.CreateAutomatedMessageDto = exports.CleanDatabaseDto = exports.WithdrawDecisionDto = exports.CreateParcelInstructionDto = exports.UpdateExternalConfigDto = exports.UpdateSmsConfigDto = exports.AddLanguageDto = exports.UpdateCancelReasonDto = exports.CreateCancelReasonDto = void 0;
const class_validator_1 = require("class-validator");
class CreateCancelReasonDto {
    reason;
    user_type;
}
exports.CreateCancelReasonDto = CreateCancelReasonDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCancelReasonDto.prototype, "reason", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsIn)(['admin', 'customer', 'store', 'deliveryman']),
    __metadata("design:type", String)
], CreateCancelReasonDto.prototype, "user_type", void 0);
class UpdateCancelReasonDto {
    reason;
    user_type;
}
exports.UpdateCancelReasonDto = UpdateCancelReasonDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateCancelReasonDto.prototype, "reason", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsIn)(['admin', 'customer', 'store', 'deliveryman']),
    __metadata("design:type", String)
], UpdateCancelReasonDto.prototype, "user_type", void 0);
class AddLanguageDto {
    code;
    direction;
}
exports.AddLanguageDto = AddLanguageDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], AddLanguageDto.prototype, "code", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], AddLanguageDto.prototype, "direction", void 0);
class UpdateSmsConfigDto {
    gateway;
    status;
    values;
}
exports.UpdateSmsConfigDto = UpdateSmsConfigDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateSmsConfigDto.prototype, "gateway", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], UpdateSmsConfigDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", Object)
], UpdateSmsConfigDto.prototype, "values", void 0);
class UpdateExternalConfigDto {
    activation_mode;
    drivemond_business_name;
    drivemond_base_url;
    drivemond_token;
    system_self_token;
}
exports.UpdateExternalConfigDto = UpdateExternalConfigDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateExternalConfigDto.prototype, "activation_mode", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateExternalConfigDto.prototype, "drivemond_business_name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateExternalConfigDto.prototype, "drivemond_base_url", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateExternalConfigDto.prototype, "drivemond_token", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateExternalConfigDto.prototype, "system_self_token", void 0);
class CreateParcelInstructionDto {
    instruction;
}
exports.CreateParcelInstructionDto = CreateParcelInstructionDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateParcelInstructionDto.prototype, "instruction", void 0);
class WithdrawDecisionDto {
    approved;
    transaction_note;
}
exports.WithdrawDecisionDto = WithdrawDecisionDto;
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.IsIn)([1, 2]),
    __metadata("design:type", Number)
], WithdrawDecisionDto.prototype, "approved", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], WithdrawDecisionDto.prototype, "transaction_note", void 0);
class CleanDatabaseDto {
    tables;
}
exports.CleanDatabaseDto = CleanDatabaseDto;
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], CleanDatabaseDto.prototype, "tables", void 0);
class CreateAutomatedMessageDto {
    message;
}
exports.CreateAutomatedMessageDto = CreateAutomatedMessageDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateAutomatedMessageDto.prototype, "message", void 0);
class ToggleStatusDto {
    status;
}
exports.ToggleStatusDto = ToggleStatusDto;
__decorate([
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], ToggleStatusDto.prototype, "status", void 0);
class ToggleBoolDto {
    active;
}
exports.ToggleBoolDto = ToggleBoolDto;
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ToggleBoolDto.prototype, "active", void 0);
//# sourceMappingURL=admin-parity.dto.js.map