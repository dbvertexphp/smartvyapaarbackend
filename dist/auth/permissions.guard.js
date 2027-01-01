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
exports.PermissionsGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const prisma_service_1 = require("../prisma/prisma.service");
const permissions_decorator_1 = require("./permissions.decorator");
let PermissionsGuard = class PermissionsGuard {
    reflector;
    prisma;
    constructor(reflector, prisma) {
        this.reflector = reflector;
        this.prisma = prisma;
    }
    async canActivate(context) {
        const required = this.reflector.getAllAndOverride(permissions_decorator_1.PERMISSIONS_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!required || required.length === 0)
            return true;
        const req = context.switchToHttp().getRequest();
        const user = req.user ?? req.admin;
        if (!user)
            throw new common_1.ForbiddenException('Access denied');
        const adminId = user.sub ?? user.id;
        if (!adminId)
            return true;
        const admin = await this.prisma.admins.findUnique({
            where: { id: BigInt(adminId) },
            select: { id: true, role_id: true, is_logged_in: true },
        });
        if (!admin)
            throw new common_1.ForbiddenException('Access denied');
        if (Number(admin.role_id) === 1)
            return true;
        const role = await this.prisma.admin_roles.findUnique({
            where: { id: admin.role_id },
            select: { modules: true, status: true },
        });
        if (!role || !role.status)
            throw new common_1.ForbiddenException('Role inactive or not found');
        let allowed = [];
        try {
            const parsed = typeof role.modules === 'string' ? JSON.parse(role.modules) : role.modules;
            if (Array.isArray(parsed))
                allowed = parsed.map(String);
        }
        catch {
            allowed = [];
        }
        const ok = required.some((perm) => allowed.includes(perm));
        if (!ok)
            throw new common_1.ForbiddenException(`Access denied: missing permission (${required.join(' | ')})`);
        return true;
    }
};
exports.PermissionsGuard = PermissionsGuard;
exports.PermissionsGuard = PermissionsGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector,
        prisma_service_1.PrismaService])
], PermissionsGuard);
//# sourceMappingURL=permissions.guard.js.map