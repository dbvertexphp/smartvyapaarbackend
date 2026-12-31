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
exports.UpdateCustomerProfileDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const trimOptionalString = ({ value }) => typeof value === 'string' && value.trim() === ''
    ? undefined
    : typeof value === 'string'
        ? value.trim()
        : value;
const normalizeOptionalEmail = ({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value;
class UpdateCustomerProfileDto {
    name;
    email;
    phone;
    otp;
    button_type;
    session_info;
    verification_on;
    verification_medium;
}
exports.UpdateCustomerProfileDto = UpdateCustomerProfileDto;
__decorate([
    (0, class_transformer_1.Transform)(trimOptionalString),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], UpdateCustomerProfileDto.prototype, "name", void 0);
__decorate([
    (0, class_transformer_1.Transform)(normalizeOptionalEmail),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsEmail)(),
    (0, class_validator_1.MaxLength)(254),
    __metadata("design:type", String)
], UpdateCustomerProfileDto.prototype, "email", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trimOptionalString),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\+[1-9]\d{7,14}$/, {
        message: 'Please enter a valid phone number with country code',
    }),
    __metadata("design:type", String)
], UpdateCustomerProfileDto.prototype, "phone", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trimOptionalString),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{6}$/, { message: 'OTP must be exactly 6 digits' }),
    __metadata("design:type", String)
], UpdateCustomerProfileDto.prototype, "otp", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trimOptionalString),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(50),
    __metadata("design:type", String)
], UpdateCustomerProfileDto.prototype, "button_type", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trimOptionalString),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(5000),
    __metadata("design:type", String)
], UpdateCustomerProfileDto.prototype, "session_info", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trimOptionalString),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(50),
    __metadata("design:type", String)
], UpdateCustomerProfileDto.prototype, "verification_on", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trimOptionalString),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(50),
    __metadata("design:type", String)
], UpdateCustomerProfileDto.prototype, "verification_medium", void 0);
//# sourceMappingURL=update-customer-profile.dto.js.map