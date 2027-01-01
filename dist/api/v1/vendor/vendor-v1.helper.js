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
exports.VendorV1Helper = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const prisma_service_1 = require("../../../prisma/prisma.service");
let VendorV1Helper = class VendorV1Helper {
    prisma;
    jwtService;
    configService;
    constructor(prisma, jwtService, configService) {
        this.prisma = prisma;
        this.jwtService = jwtService;
        this.configService = configService;
    }
    async resolveVendor(authHeader, queryToken) {
        const raw = (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined) ||
            (queryToken ? String(queryToken).trim() : undefined);
        if (!raw) {
            throw new common_1.UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
        }
        try {
            const payload = await this.jwtService.verifyAsync(raw, {
                secret: this.configService.get('JWT_SECRET'),
            });
            if ((payload?.role === 'vendor' || payload?.role === 'vendor_employee') && payload?.sub) {
                const vendor = await this.prisma.vendors.findUnique({ where: { id: BigInt(payload.sub) } });
                if (vendor) {
                    const store = payload.store_id
                        ? await this.prisma.stores.findUnique({ where: { id: BigInt(payload.store_id) } })
                        : await this.prisma.stores.findFirst({ where: { vendor_id: vendor.id } });
                    return { vendor, store };
                }
            }
        }
        catch {
        }
        const vendor = await this.prisma.vendors.findFirst({ where: { auth_token: raw } });
        if (vendor) {
            const store = await this.prisma.stores.findFirst({ where: { vendor_id: vendor.id } });
            return { vendor, store };
        }
        const emp = await this.prisma.vendor_employees.findFirst({ where: { auth_token: raw } });
        if (emp) {
            const vendorOwner = await this.prisma.vendors.findUnique({ where: { id: emp.vendor_id } });
            const store = await this.prisma.stores.findUnique({ where: { id: emp.store_id } });
            if (vendorOwner)
                return { vendor: vendorOwner, store, employee: emp };
        }
        throw new common_1.UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
    }
};
exports.VendorV1Helper = VendorV1Helper;
exports.VendorV1Helper = VendorV1Helper = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        config_1.ConfigService])
], VendorV1Helper);
//# sourceMappingURL=vendor-v1.helper.js.map