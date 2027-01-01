"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiV1Module = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const prisma_module_1 = require("../../prisma/prisma.module");
const user_auth_module_1 = require("../../user/auth/V1/user-auth.module");
const auth_extra_v1_controller_1 = require("./auth/auth-extra-v1.controller");
const config_v1_controller_1 = require("./config/config-v1.controller");
const customer_extra_v1_controller_1 = require("./customer/customer-extra-v1.controller");
const catalog_v1_controller_1 = require("./catalog/catalog-v1.controller");
const item_v1_controller_1 = require("./item/item-v1.controller");
const store_v1_controller_1 = require("./store/store-v1.controller");
const cart_v1_controller_1 = require("./cart/cart-v1.controller");
const order_v1_controller_1 = require("./order/order-v1.controller");
const vendor_v1_helper_1 = require("./vendor/vendor-v1.helper");
const vendor_core_v1_controller_1 = require("./vendor/vendor-core-v1.controller");
const vendor_catalog_v1_controller_1 = require("./vendor/vendor-catalog-v1.controller");
let ApiV1Module = class ApiV1Module {
};
exports.ApiV1Module = ApiV1Module;
exports.ApiV1Module = ApiV1Module = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, user_auth_module_1.UserAuthModule, jwt_1.JwtModule.register({})],
        controllers: [
            auth_extra_v1_controller_1.AuthExtraV1Controller,
            config_v1_controller_1.ConfigV1Controller,
            customer_extra_v1_controller_1.CustomerExtraV1Controller,
            catalog_v1_controller_1.CatalogV1Controller,
            item_v1_controller_1.ItemV1Controller,
            store_v1_controller_1.StoreV1Controller,
            cart_v1_controller_1.CartV1Controller,
            order_v1_controller_1.OrderV1Controller,
            vendor_core_v1_controller_1.VendorCoreV1Controller,
            vendor_catalog_v1_controller_1.VendorCatalogV1Controller,
        ],
        providers: [vendor_v1_helper_1.VendorV1Helper],
    })
], ApiV1Module);
//# sourceMappingURL=api-v1.module.js.map