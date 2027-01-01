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
exports.UserLoginDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const normalizePhone = ({ value }) => {
    if (typeof value !== 'string')
        return value;
    const phone = value.trim();
    if (!phone)
        return undefined;
    return /^\d{10}$/.test(phone) ? `+91${phone}` : phone;
};
const normalizeEmail = ({ value }) => {
    if (typeof value !== 'string')
        return value;
    const email = value.trim().toLowerCase();
    return email || undefined;
};
class UserLoginDto {
    phone;
    login_type;
    field_type;
    email_or_phone;
    country_code;
    verified;
    email;
    password;
    guest_id;
    otp;
}
exports.UserLoginDto = UserLoginDto;
__decorate([
    (0, class_transformer_1.Transform)(normalizePhone),
    (0, class_validator_1.ValidateIf)((dto) => dto.login_type?.trim().toLowerCase() === 'otp' ||
        (typeof dto.phone === 'string' && dto.phone.trim().length > 0)),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.Matches)(/^\+?[1-9]\d{7,14}$/, {
        message: 'Please enter a valid phone number with country code',
    }),
    __metadata("design:type", String)
], UserLoginDto.prototype, "phone", void 0);
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsIn)(['otp', 'password', 'manual', 'social']),
    __metadata("design:type", String)
], UserLoginDto.prototype, "login_type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UserLoginDto.prototype, "field_type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UserLoginDto.prototype, "email_or_phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UserLoginDto.prototype, "country_code", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UserLoginDto.prototype, "verified", void 0);
__decorate([
    (0, class_transformer_1.Transform)(normalizeEmail),
    (0, class_validator_1.ValidateIf)((dto) => typeof dto.email === 'string' && dto.email.trim().length > 0),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], UserLoginDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.ValidateIf)((dto) => dto.login_type?.trim().toLowerCase() === 'password' ||
        dto.login_type?.trim().toLowerCase() === 'manual'),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], UserLoginDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UserLoginDto.prototype, "guest_id", void 0);
__decorate([
    (0, class_validator_1.ValidateIf)((dto) => dto.login_type?.trim().toLowerCase() === 'otp' &&
        typeof dto.otp === 'string' &&
        dto.otp.trim().length > 0),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.Matches)(/^\d{6}$/, {
        message: 'OTP must be exactly 6 digits',
    }),
    __metadata("design:type", String)
], UserLoginDto.prototype, "otp", void 0);
//# sourceMappingURL=user-login.dto.js.map