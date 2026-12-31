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
exports.VerifyPhoneDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const normalizePhone = ({ value }) => {
    if (typeof value !== 'string')
        return value;
    const phone = value.trim();
    return /^\d{10}$/.test(phone) ? `+91${phone}` : phone;
};
class VerifyPhoneDto {
    phone;
    verification_type;
    otp;
    login_type;
    guest_id;
}
exports.VerifyPhoneDto = VerifyPhoneDto;
__decorate([
    (0, class_transformer_1.Transform)(normalizePhone),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.Matches)(/^\+[1-9]\d{7,14}$/, {
        message: 'Please enter a valid phone number with country code',
    }),
    __metadata("design:type", String)
], VerifyPhoneDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['phone', 'email']),
    __metadata("design:type", String)
], VerifyPhoneDto.prototype, "verification_type", void 0);
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => value === undefined || value === null ? value : String(value)),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.Matches)(/^\d{6}$/, {
        message: 'OTP must be exactly 6 digits',
    }),
    __metadata("design:type", String)
], VerifyPhoneDto.prototype, "otp", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsIn)(['otp']),
    __metadata("design:type", String)
], VerifyPhoneDto.prototype, "login_type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === undefined || value === null ? value : String(value)),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VerifyPhoneDto.prototype, "guest_id", void 0);
//# sourceMappingURL=verify-phone.dto.js.map