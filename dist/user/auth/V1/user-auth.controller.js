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
exports.UserAuthController = void 0;
const common_1 = require("@nestjs/common");
const user_auth_service_1 = require("./user-auth.service");
const user_login_dto_1 = require("./dto/user-login.dto");
const verify_phone_dto_1 = require("./dto/verify-phone.dto");
const user_sign_up_dto_1 = require("./dto/user-sign-up.dto");
const guest_request_dto_1 = require("./dto/guest-request.dto");
let UserAuthController = class UserAuthController {
    userAuthService;
    constructor(userAuthService) {
        this.userAuthService = userAuthService;
    }
    guestRequest(dto) {
        return this.userAuthService.guestRequest(dto);
    }
    signUp(dto) {
        return this.userAuthService.signUp(dto);
    }
    updateInfo(body, request) {
        return this.userAuthService.updateInfo(body, request);
    }
    login(dto) {
        return this.userAuthService.login(dto);
    }
    verifyPhone(dto) {
        return this.userAuthService.verifyPhone(dto);
    }
};
exports.UserAuthController = UserAuthController;
__decorate([
    (0, common_1.Post)('guest/request'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [guest_request_dto_1.GuestRequestDto]),
    __metadata("design:returntype", void 0)
], UserAuthController.prototype, "guestRequest", null);
__decorate([
    (0, common_1.Post)('sign-up'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_sign_up_dto_1.UserSignUpDto]),
    __metadata("design:returntype", void 0)
], UserAuthController.prototype, "signUp", null);
__decorate([
    (0, common_1.Post)('update-info'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], UserAuthController.prototype, "updateInfo", null);
__decorate([
    (0, common_1.Post)('login'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_login_dto_1.UserLoginDto]),
    __metadata("design:returntype", void 0)
], UserAuthController.prototype, "login", null);
__decorate([
    (0, common_1.Post)('verify-phone'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [verify_phone_dto_1.VerifyPhoneDto]),
    __metadata("design:returntype", void 0)
], UserAuthController.prototype, "verifyPhone", null);
exports.UserAuthController = UserAuthController = __decorate([
    (0, common_1.Controller)('v1/auth'),
    __metadata("design:paramtypes", [user_auth_service_1.UserAuthService])
], UserAuthController);
//# sourceMappingURL=user-auth.controller.js.map