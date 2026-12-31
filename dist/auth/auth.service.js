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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const bcrypt = __importStar(require("bcryptjs"));
const promises_1 = require("fs/promises");
const prisma_service_1 = require("../prisma/prisma.service");
const compress_image_1 = require("../common/image/compress-image");
let AuthService = class AuthService {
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
    async login(dto) {
        const admin = await this.prisma.admins.findFirst({
            where: { email: { equals: dto.email.trim(), mode: 'insensitive' } },
        });
        if (!admin || !(await this.compareLaravelPassword(dto.password, admin.password))) {
            throw new common_1.UnauthorizedException('Credentials does not match.');
        }
        const isSuperAdmin = admin.role_id === BigInt(1);
        if (dto.login_type === 'admin-employee' && isSuperAdmin) {
            throw new common_1.UnauthorizedException('Credentials does not match.');
        }
        if (dto.login_type === 'admin' && !isSuperAdmin) {
            throw new common_1.UnauthorizedException('Credentials does not match.');
        }
        const profile = await this.toProfileWithPermissions(admin);
        const payload = {
            sub: String(admin.id),
            email: admin.email,
            role: isSuperAdmin ? 'admin' : 'employee',
            role_id: Number(admin.role_id),
            permissions: profile.permissions,
        };
        const token = await this.jwtService.signAsync(payload, {
            secret: this.configService.get('JWT_SECRET'),
            expiresIn: this.configService.get('JWT_EXPIRES_IN', '7d'),
        });
        return {
            accessToken: token,
            token,
            admin: profile,
        };
    }
    async getLoginUrls() {
        const rows = await this.prisma.data_settings.findMany({
            where: {
                key: {
                    in: ['admin_login_url', 'admin_employee_login_url', 'store_login_url', 'store_employee_login_url'],
                },
            },
        });
        const map = {};
        for (const r of rows) {
            if (r.key && r.value)
                map[r.key] = r.value;
        }
        return {
            admin_login_url: map['admin_login_url'] || 'admin',
            admin_employee_login_url: map['admin_employee_login_url'] || 'admin-employee',
            store_login_url: map['store_login_url'] || 'vendor',
            store_employee_login_url: map['store_employee_login_url'] || 'vendor-employee',
        };
    }
    async getProfile(adminId) {
        const admin = await this.prisma.admins.findUnique({
            where: { id: BigInt(adminId) },
        });
        if (!admin) {
            throw new common_1.UnauthorizedException('Admin account not found');
        }
        return this.toProfileWithPermissions(admin);
    }
    async updateProfile(adminId, dto, file) {
        const id = BigInt(adminId);
        const admin = await this.prisma.admins.findUnique({ where: { id } });
        if (!admin) {
            throw new common_1.UnauthorizedException('Admin account not found');
        }
        const email = dto.email.trim().toLowerCase();
        const phone = dto.phone.trim();
        const emailTaken = await this.prisma.admins.findFirst({
            where: { email, NOT: { id } },
        });
        if (emailTaken) {
            throw new common_1.ConflictException('The email has already been taken.');
        }
        const phoneTaken = await this.prisma.admins.findFirst({
            where: { phone, NOT: { id } },
        });
        if (phoneTaken) {
            throw new common_1.ConflictException('The phone has already been taken.');
        }
        const newImage = file ? await this.saveImage(file) : undefined;
        try {
            const updated = await this.prisma.admins.update({
                where: { id },
                data: {
                    f_name: dto.f_name.trim(),
                    l_name: dto.l_name.trim(),
                    email,
                    phone,
                    ...(newImage ? { image: newImage } : {}),
                    updated_at: new Date(),
                },
            });
            if (newImage && admin.image) {
                await (0, promises_1.unlink)(admin.image).catch(() => undefined);
            }
            return {
                message: 'Admin updated successfully!',
                admin: await this.toProfileWithPermissions(updated),
            };
        }
        catch (error) {
            if (newImage)
                await (0, promises_1.unlink)(newImage).catch(() => undefined);
            throw error;
        }
    }
    async updatePassword(adminId, dto) {
        if (dto.password !== dto.confirm_password) {
            throw new common_1.BadRequestException('Password and confirm password do not match');
        }
        const id = BigInt(adminId);
        const admin = await this.prisma.admins.findUnique({ where: { id } });
        if (!admin) {
            throw new common_1.UnauthorizedException('Admin account not found');
        }
        const hashedPassword = await bcrypt.hash(dto.password, 10);
        await this.prisma.admins.update({
            where: { id },
            data: { password: hashedPassword, updated_at: new Date() },
        });
        return {
            success: true,
            message: 'Password updated successfully!',
        };
    }
    async saveImage(file) {
        const dir = 'uploads/admin';
        await (0, promises_1.mkdir)(dir, { recursive: true });
        const compressed = await (0, compress_image_1.compressImage)(file.buffer);
        const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}.webp`;
        await (0, promises_1.writeFile)(`${dir}/${fileName}`, compressed);
        return `${dir}/${fileName}`;
    }
    async toProfileWithPermissions(admin) {
        const isSuperAdmin = admin.role_id === BigInt(1);
        let roleName = isSuperAdmin ? 'Master admin' : 'Employee';
        let permissions = isSuperAdmin ? ['*'] : [];
        if (!isSuperAdmin) {
            const role = await this.prisma.admin_roles.findUnique({
                where: { id: admin.role_id },
            });
            if (role) {
                roleName = role.name;
                if (role.modules) {
                    try {
                        const parsed = JSON.parse(role.modules);
                        if (Array.isArray(parsed)) {
                            permissions = parsed.map((m) => String(m));
                        }
                    }
                    catch {
                        permissions = [];
                    }
                }
            }
        }
        return {
            id: Number(admin.id),
            f_name: admin.f_name,
            l_name: admin.l_name,
            email: admin.email,
            phone: admin.phone,
            image: admin.image,
            role_id: Number(admin.role_id),
            role: isSuperAdmin ? 'admin' : 'employee',
            role_name: roleName,
            is_super_admin: isSuperAdmin,
            permissions,
        };
    }
    toProfile(admin) {
        return {
            id: Number(admin.id),
            f_name: admin.f_name,
            l_name: admin.l_name,
            email: admin.email,
            phone: admin.phone,
            image: admin.image,
            role_id: Number(admin.role_id),
            role: admin.role_id === BigInt(1) ? 'admin' : 'employee',
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        config_1.ConfigService])
], AuthService);
//# sourceMappingURL=auth.service.js.map