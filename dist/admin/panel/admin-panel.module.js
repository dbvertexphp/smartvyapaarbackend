"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminPanelModule = void 0;
const common_1 = require("@nestjs/common");
const auth_module_1 = require("../../auth/auth.module");
const prisma_module_1 = require("../../prisma/prisma.module");
const admin_panel_controller_1 = require("./admin-panel.controller");
const admin_extras_controller_1 = require("./admin-extras.controller");
const admin_promotions_controller_1 = require("./admin-promotions.controller");
const admin_users_controller_1 = require("./admin-users.controller");
const admin_transactions_controller_1 = require("./admin-transactions.controller");
const admin_settings_controller_1 = require("./admin-settings.controller");
const admin_parity_controller_1 = require("../parity/admin-parity.controller");
const admin_parity_service_1 = require("../parity/admin-parity.service");
const permissions_guard_1 = require("../../auth/permissions.guard");
let AdminPanelModule = class AdminPanelModule {
};
exports.AdminPanelModule = AdminPanelModule;
exports.AdminPanelModule = AdminPanelModule = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, auth_module_1.AuthModule],
        controllers: [
            admin_panel_controller_1.AdminPanelController,
            admin_extras_controller_1.AdminExtrasController,
            admin_promotions_controller_1.AdminPromotionsController,
            admin_users_controller_1.AdminUsersController,
            admin_transactions_controller_1.AdminTransactionsController,
            admin_settings_controller_1.AdminSettingsController,
            admin_parity_controller_1.AdminParityController,
        ],
        providers: [admin_parity_service_1.AdminParityService, permissions_guard_1.PermissionsGuard],
    })
], AdminPanelModule);
//# sourceMappingURL=admin-panel.module.js.map