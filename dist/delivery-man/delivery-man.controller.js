"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeliveryManController = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const bcrypt = __importStar(require("bcryptjs"));
const prisma_service_1 = require("../prisma/prisma.service");
let DeliveryManController = class DeliveryManController {
    prisma;
    jwtService;
    configService;
    constructor(prisma, jwtService, configService) {
        this.prisma = prisma;
        this.jwtService = jwtService;
        this.configService = configService;
    }
    compareLaravelPassword(plain, hash) {
        const normalized = hash.startsWith('$2y$') ? `$2a$${hash.slice(4)}` : hash;
        return bcrypt.compare(plain, normalized);
    }
    async getDm(authHeader) {
        const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
        if (!token)
            throw new common_1.UnauthorizedException('Missing delivery man token');
        try {
            const payload = await this.jwtService.verifyAsync(token, {
                secret: this.configService.get('JWT_SECRET'),
            });
            if (payload.role !== 'delivery_man')
                throw new common_1.UnauthorizedException('Invalid token');
            const dm = await this.prisma.delivery_men.findUnique({ where: { id: BigInt(payload.sub) } });
            if (!dm)
                throw new common_1.UnauthorizedException('Delivery man not found');
            return dm;
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or expired delivery man token');
        }
    }
    async login(body) {
        const dm = body.phone
            ? await this.prisma.delivery_men.findFirst({ where: { phone: body.phone.trim() } })
            : await this.prisma.delivery_men.findFirst({
                where: { email: { equals: (body.email || '').trim(), mode: 'insensitive' } },
            });
        if (!dm || !(await this.compareLaravelPassword(body.password || '', dm.password))) {
            throw new common_1.UnauthorizedException('Invalid delivery man credentials');
        }
        const token = await this.jwtService.signAsync({ sub: String(dm.id), phone: dm.phone, role: 'delivery_man' }, { secret: this.configService.get('JWT_SECRET'), expiresIn: '7d' });
        return {
            token,
            delivery_man: {
                id: Number(dm.id),
                f_name: dm.f_name,
                l_name: dm.l_name,
                phone: dm.phone,
                email: dm.email,
                zone_id: dm.zone_id ? Number(dm.zone_id) : null,
            },
        };
    }
    async profile(auth) {
        const dm = await this.getDm(auth);
        return {
            id: Number(dm.id),
            f_name: dm.f_name,
            l_name: dm.l_name,
            phone: dm.phone,
            email: dm.email,
            zone_id: dm.zone_id ? Number(dm.zone_id) : null,
            order_count: dm.order_count,
            active: dm.active,
            status: dm.status,
        };
    }
    async currentOrders(auth) {
        const dm = await this.getDm(auth);
        return this.prisma.orders.findMany({
            where: {
                delivery_man_id: dm.id,
                order_status: { in: ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'] },
            },
            orderBy: { id: 'desc' },
        });
    }
    async allOrders(auth) {
        const dm = await this.getDm(auth);
        return this.prisma.orders.findMany({
            where: { delivery_man_id: dm.id },
            orderBy: { id: 'desc' },
            take: 100,
        });
    }
    async updateOrderStatus(auth, body) {
        const dm = await this.getDm(auth);
        const updated = await this.prisma.orders.updateMany({
            where: { id: BigInt(body.order_id), delivery_man_id: dm.id },
            data: { order_status: body.status, updated_at: new Date() },
        });
        return { message: 'Order status updated', updated: updated.count };
    }
};
exports.DeliveryManController = DeliveryManController;
__decorate([
    (0, common_1.Post)('auth/delivery-man/login'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "login", null);
__decorate([
    (0, common_1.Get)('delivery-man/profile'),
    __param(0, (0, common_1.Headers)('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "profile", null);
__decorate([
    (0, common_1.Get)('delivery-man/current-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "currentOrders", null);
__decorate([
    (0, common_1.Get)('delivery-man/all-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "allOrders", null);
__decorate([
    (0, common_1.Put)('delivery-man/update-order-status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "updateOrderStatus", null);
exports.DeliveryManController = DeliveryManController = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        config_1.ConfigService])
], DeliveryManController);
//# sourceMappingURL=delivery-man.controller.js.map