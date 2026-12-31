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
exports.CustomerController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const multer_config_1 = require("../common/multer/multer.config");
const user_auth_guard_1 = require("../user/auth/V1/user-auth.guard");
const customer_service_1 = require("./customer.service");
const add_customer_address_dto_1 = require("./dto/add-customer-address.dto");
const update_customer_address_dto_1 = require("./dto/update-customer-address.dto");
const update_customer_profile_dto_1 = require("./dto/update-customer-profile.dto");
let CustomerController = class CustomerController {
    customerService;
    constructor(customerService) {
        this.customerService = customerService;
    }
    info(request, lang) {
        return this.customerService.getInfo(request.user.sub, lang);
    }
    updateProfile(dto, image, request) {
        return this.customerService.updateProfile(request.user.sub, dto, image);
    }
    addAddress(dto, request) {
        return this.customerService.addAddress(request.user.sub, dto);
    }
    updateAddress(addressId, dto, request) {
        return this.customerService.updateAddress(request.user.sub, addressId, dto);
    }
    deleteAddress(addressId, request) {
        return this.customerService.deleteAddress(request.user.sub, addressId);
    }
    getAddressList(request, limit = '10', offset = '1') {
        return this.customerService.getAddressList(request.user.sub, limit, offset);
    }
    removeAccount(request) {
        return this.customerService.removeAccount(request.user.sub);
    }
};
exports.CustomerController = CustomerController;
__decorate([
    (0, common_1.Get)('info'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-localization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CustomerController.prototype, "info", null);
__decorate([
    (0, common_1.Post)('update-profile'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('image', multer_config_1.imageMulterOptions)),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.UploadedFile)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [update_customer_profile_dto_1.UpdateCustomerProfileDto, Object, Object]),
    __metadata("design:returntype", void 0)
], CustomerController.prototype, "updateProfile", null);
__decorate([
    (0, common_1.Post)('address/add'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [add_customer_address_dto_1.AddCustomerAddressDto, Object]),
    __metadata("design:returntype", void 0)
], CustomerController.prototype, "addAddress", null);
__decorate([
    (0, common_1.Put)('address/update/:address_id'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    __param(0, (0, common_1.Param)('address_id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, update_customer_address_dto_1.UpdateCustomerAddressDto, Object]),
    __metadata("design:returntype", void 0)
], CustomerController.prototype, "updateAddress", null);
__decorate([
    (0, common_1.Delete)('address/delete'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    __param(0, (0, common_1.Query)('address_id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], CustomerController.prototype, "deleteAddress", null);
__decorate([
    (0, common_1.Get)('address/list'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", void 0)
], CustomerController.prototype, "getAddressList", null);
__decorate([
    (0, common_1.Delete)('remove-account'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CustomerController.prototype, "removeAccount", null);
exports.CustomerController = CustomerController = __decorate([
    (0, common_1.Controller)('v1/customer'),
    __metadata("design:paramtypes", [customer_service_1.CustomerService])
], CustomerController);
//# sourceMappingURL=customer.controller.js.map