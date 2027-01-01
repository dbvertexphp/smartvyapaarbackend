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
exports.UserAuthService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const bcrypt = __importStar(require("bcryptjs"));
const crypto_1 = require("crypto");
const api_v1_helpers_1 = require("../../../api/v1/common/api-v1.helpers");
const prisma_service_1 = require("../../../prisma/prisma.service");
const user_access_token_service_1 = require("./token/user-access-token.service");
let UserAuthService = class UserAuthService {
    prisma;
    userAccessTokenService;
    constructor(prisma, userAccessTokenService) {
        this.prisma = prisma;
        this.userAccessTokenService = userAccessTokenService;
    }
    compareLaravelPassword(plain, hash) {
        const normalized = hash.startsWith('$2y$') ? `$2a$${hash.slice(4)}` : hash;
        return bcrypt.compare(plain, normalized);
    }
    async sendMsg91Otp(phone, otp) {
        const digits = phone.replace(/\D/g, '');
        const mobile = digits.length === 10 ? `91${digits}` : digits;
        const authKey = process.env.MSG91_AUTH_KEY || '438682A3UalGNYdf67936916P1';
        const templateId = process.env.MSG91_TEMPLATE_ID || '682c9455d6fc050fb51dcbe2';
        try {
            const resp = await fetch('https://control.msg91.com/api/v5/flow/', {
                method: 'POST',
                headers: {
                    authkey: authKey,
                    'content-type': 'application/json',
                },
                body: JSON.stringify({
                    template_id: templateId,
                    short_url: '0',
                    recipients: [{ mobiles: mobile, var: String(otp) }],
                }),
            });
            return resp.ok;
        }
        catch {
            return false;
        }
    }
    async guestRequest(dto) {
        let guest = dto.fcm_token
            ? await this.prisma.guests.findFirst({
                where: { fcm_token: dto.fcm_token },
            })
            : null;
        if (!guest) {
            guest = await this.prisma.guests.create({
                data: {
                    fcm_token: dto.fcm_token ?? null,
                    created_at: new Date(),
                    updated_at: new Date(),
                },
            });
        }
        return { message: 'Guest verified', guest_id: Number(guest.id) };
    }
    async updateInfo(dto, request) {
        const rawName = String(dto?.name ?? '').trim();
        if (!rawName || rawName.length < 2) {
            throw new common_1.BadRequestException('Name is required');
        }
        const parts = rawName.split(/\s+/);
        const f_name = parts[0] || '';
        const l_name = parts.slice(1).join(' ');
        const loginType = String(dto?.login_type || 'otp').toLowerCase();
        const authUserId = typeof request === 'string'
            ? BigInt(request)
            : await (0, api_v1_helpers_1.extractOptionalUserId)(request, this.userAccessTokenService);
        let user = null;
        if (authUserId) {
            user = await this.prisma.users.findUnique({ where: { id: authUserId } });
        }
        else if (dto?.phone) {
            const digits = String(dto.phone).replace(/\D/g, '').slice(-10);
            user = await this.prisma.users.findFirst({
                where: {
                    OR: [
                        { phone: String(dto.phone).trim() },
                        { phone: { endsWith: digits } },
                    ],
                },
            });
        }
        else if (dto?.email) {
            user = await this.prisma.users.findFirst({
                where: { email: String(dto.email).trim().toLowerCase() },
            });
        }
        const now = new Date();
        if (!user && dto?.phone) {
            user = await this.prisma.users.create({
                data: {
                    phone: String(dto.phone).trim(),
                    login_medium: loginType,
                    is_phone_verified: loginType === 'otp' ? 1 : 0,
                    password: await bcrypt.hash((0, crypto_1.randomUUID)(), 10),
                    status: 1,
                    created_at: now,
                    updated_at: now,
                },
            });
        }
        if (!user)
            throw new common_1.NotFoundException('User not found.');
        let ref_by = user.ref_by ?? null;
        if (dto?.ref_code) {
            const refSetting = await this.prisma.business_settings.findFirst({
                where: { key: 'ref_earning_status' },
            });
            if (refSetting?.value === '1') {
                const referrer = await this.prisma.users.findFirst({
                    where: { ref_code: String(dto.ref_code).trim() },
                });
                if (referrer && referrer.status) {
                    await this.prisma.users.update({
                        where: { id: referrer.id },
                        data: {
                            wallet_balance: Number(referrer.wallet_balance || 0) + 5,
                            updated_at: now,
                        },
                    });
                    ref_by = referrer.id;
                }
            }
        }
        let refCode = user.ref_code;
        if (!refCode) {
            refCode = `REF${(0, crypto_1.randomInt)(100000, 999999)}`;
        }
        const updatedUser = await this.prisma.users.update({
            where: { id: user.id },
            data: {
                f_name,
                l_name,
                email: dto?.email ?? user.email ?? null,
                ref_by,
                ref_code: refCode,
                updated_at: now,
            },
        });
        if (ref_by) {
            try {
                await this.prisma.$executeRaw `
          INSERT INTO user_refer_use (user_id, ref_user_id, created_at)
          VALUES (${updatedUser.id}, ${ref_by}, ${now})
        `;
            }
            catch { }
        }
        if (dto?.guest_id && /^\d+$/.test(String(dto.guest_id))) {
            await this.prisma.carts.updateMany({
                where: { user_id: BigInt(dto.guest_id), is_guest: 1 },
                data: { user_id: updatedUser.id, is_guest: 0, updated_at: now },
            });
        }
        const token = await this.userAccessTokenService.generateAccessToken(updatedUser);
        return {
            token,
            is_phone_verified: 1,
            is_email_verified: updatedUser.email ? 1 : 0,
            is_personal_info: 1,
            login_type: loginType,
            email: updatedUser.email ?? null,
        };
    }
    async signUp(dto) {
        const phone = dto.phone;
        const email = dto.email;
        const user = await this.prisma.users.findUnique({ where: { phone } });
        if (email) {
            const emailOwner = await this.prisma.users.findFirst({
                where: { email },
            });
            if (emailOwner && emailOwner.id !== user?.id) {
                throw new common_1.ConflictException('The email has already been taken.');
            }
        }
        if (user?.password) {
            throw new common_1.ConflictException('An account already exists for this phone number.');
        }
        const passwordHash = await bcrypt.hash(dto.password, 10);
        const now = new Date();
        const profileData = {
            f_name: dto.f_name || dto.name || '',
            l_name: dto.l_name || '',
            phone,
            email,
            password: passwordHash,
            ref_code: dto.ref_code ?? null,
            cm_firebase_token: dto.cm_firebase_token ?? null,
            updated_at: now,
        };
        try {
            const savedUser = user
                ? await this.prisma.users.update({
                    where: { id: user.id },
                    data: profileData,
                })
                : await this.prisma.users.create({
                    data: { ...profileData, created_at: now },
                });
            const accessToken = await this.userAccessTokenService.generateAccessToken(savedUser);
            return {
                token: accessToken,
                is_phone_verified: savedUser.is_phone_verified ? 1 : 0,
                is_email_verified: savedUser.is_email_verified ? 1 : 0,
                is_personal_info: savedUser.f_name ? 1 : 0,
                is_exist_user: null,
                login_type: 'manual',
                email: savedUser.email ?? null,
            };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002') {
                throw new common_1.ConflictException('The email or phone number has already been taken.');
            }
            throw error;
        }
    }
    async login(dto) {
        const loginType = (dto.login_type || 'manual').trim().toLowerCase();
        if (loginType === 'password' || loginType === 'manual') {
            const identifier = (dto.email_or_phone ||
                dto.email ||
                dto.phone ||
                '').trim();
            const fieldType = (dto.field_type || '').trim().toLowerCase();
            const isEmail = fieldType === 'email' ||
                (fieldType !== 'phone' && identifier.includes('@'));
            if (!identifier) {
                throw new common_1.BadRequestException({
                    errors: [{ code: 'email_or_phone', message: 'Provide either a phone number or email for login.' }],
                });
            }
            const digits = identifier.replace(/\D/g, '');
            const phoneOrClauses = [{ phone: identifier }];
            if (/^\d{10}$/.test(digits)) {
                phoneOrClauses.push({ phone: `+91${digits}` }, { phone: `91${digits}` });
            }
            if (digits.length >= 10) {
                phoneOrClauses.push({ phone: { endsWith: digits.slice(-10) } });
            }
            const user = isEmail
                ? await this.prisma.users.findFirst({
                    where: { email: { equals: identifier, mode: 'insensitive' } },
                })
                : await this.prisma.users.findFirst({
                    where: { OR: phoneOrClauses },
                });
            if (!user?.password ||
                !(await this.compareLaravelPassword(dto.password ?? '', user.password))) {
                throw new common_1.UnauthorizedException({
                    errors: [{ code: 'auth-001', message: 'User credential does not match' }],
                });
            }
            if (!user.status) {
                throw new common_1.BadRequestException({
                    errors: [{ code: 'auth-003', message: 'Your account is blocked' }],
                });
            }
            const now = new Date();
            const refCode = user.ref_code ||
                `SV${String(user.id)}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
            await this.prisma.users.update({
                where: { id: user.id },
                data: {
                    login_medium: 'manual',
                    ...(user.ref_code ? {} : { ref_code: refCode }),
                    updated_at: now,
                },
            });
            const isPersonalInfo = user.f_name ? 1 : 0;
            const accessToken = isPersonalInfo === 1
                ? await this.userAccessTokenService.generateAccessToken(user)
                : null;
            if (isPersonalInfo === 1 && dto.guest_id && /^\d+$/.test(String(dto.guest_id))) {
                await this.prisma.carts.updateMany({
                    where: { user_id: BigInt(dto.guest_id), is_guest: 1 },
                    data: { user_id: user.id, is_guest: 0, updated_at: now },
                });
            }
            return {
                token: accessToken,
                is_phone_verified: 1,
                is_email_verified: 1,
                is_personal_info: isPersonalInfo,
                is_exist_user: null,
                login_type: 'manual',
                email: user.email ?? null,
            };
        }
        if (loginType !== 'otp' || !dto.phone) {
            throw new common_1.BadRequestException('Invalid login type');
        }
        const phone = dto.phone.trim();
        const digits = phone.replace(/\D/g, '');
        const isTestPhone = digits === '919406783489' || digits === '9406783489';
        let user = await this.prisma.users.findFirst({
            where: {
                OR: [{ phone }, { phone: { endsWith: digits.slice(-10) } }],
            },
        });
        if (!user) {
            user = await this.prisma.users.create({
                data: {
                    phone,
                    is_phone_verified: 0,
                    login_medium: 'otp',
                    status: 1,
                    created_at: new Date(),
                    updated_at: new Date(),
                },
            });
        }
        const userIdStr = String(user.id);
        if (dto.otp) {
            const isBypass = isTestPhone && String(dto.otp) === '123456';
            if (!isBypass) {
                const otpRecord = await this.prisma.user_otps.findFirst({
                    where: {
                        userId: userIdStr,
                        expiresAt: { gt: new Date() },
                        verified: false,
                    },
                    orderBy: { createdAt: 'desc' },
                });
                if (!otpRecord)
                    throw new common_1.BadRequestException('OTP expired or not found');
                if (dto.otp !== otpRecord.otp)
                    throw new common_1.BadRequestException('OTP does not match');
                await this.prisma.user_otps.update({
                    where: { id: otpRecord.id },
                    data: { verified: true },
                });
            }
            if (user.is_phone_verified === 0) {
                user = await this.prisma.users.update({
                    where: { id: user.id },
                    data: { is_phone_verified: 1 },
                });
            }
            const accessToken = await this.userAccessTokenService.generateAccessToken(user);
            return {
                token: accessToken,
                is_phone_verified: 1,
                is_email_verified: 1,
                is_personal_info: user.f_name ? 1 : 0,
                is_exist_user: null,
                login_type: 'otp',
                email: user.email ?? null,
            };
        }
        const otp = isTestPhone || process.env.APP_MODE === 'test'
            ? '123456'
            : (0, crypto_1.randomInt)(100000, 1000000).toString();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
        await this.prisma.user_otps.updateMany({
            where: { userId: userIdStr, verified: false },
            data: { expiresAt: new Date() },
        });
        await this.prisma.user_otps.create({
            data: { id: (0, crypto_1.randomUUID)(), userId: userIdStr, otp, expiresAt },
        });
        try {
            const now = new Date();
            await this.prisma
                .$executeRaw `DELETE FROM phone_verifications WHERE phone = ${phone}`;
            await this.prisma.$executeRaw `
        INSERT INTO phone_verifications (phone, token, otp_hit_count, is_temp_blocked, created_at, updated_at)
        VALUES (${phone}, ${otp}, 0, 0, ${now}, ${now})
      `;
        }
        catch { }
        if (!isTestPhone && process.env.APP_MODE !== 'test') {
            await this.sendMsg91Otp(phone, otp);
        }
        return {
            message: 'OTP sent successfully',
            otp: process.env.APP_MODE === 'test' || process.env.OTP_DEBUG === 'true'
                ? otp
                : null,
            is_phone_verified: 0,
            is_personal_info: 0,
        };
    }
    async verifyPhone(dto) {
        const phone = dto.phone.trim();
        const digits = phone.replace(/\D/g, '');
        const isTestBypass = (digits === '919406783489' || digits === '9406783489') &&
            String(dto.otp) === '123456';
        let user = await this.prisma.users.findFirst({
            where: {
                OR: [{ phone }, { phone: { endsWith: digits.slice(-10) } }],
            },
        });
        if (!isTestBypass) {
            if (!user)
                throw new common_1.NotFoundException('OTP does not match');
            const otpRecord = await this.prisma.user_otps.findFirst({
                where: {
                    userId: String(user.id),
                    expiresAt: { gt: new Date() },
                    verified: false,
                },
                orderBy: { createdAt: 'desc' },
            });
            if (!otpRecord || dto.otp !== otpRecord.otp) {
                throw new common_1.NotFoundException('OTP does not match');
            }
            await this.prisma.user_otps.update({
                where: { id: otpRecord.id },
                data: { verified: true },
            });
        }
        if (!user) {
            user = await this.prisma.users.create({
                data: {
                    phone,
                    password: await bcrypt.hash(phone, 10),
                    is_phone_verified: 1,
                    login_medium: 'otp',
                    status: 1,
                    created_at: new Date(),
                    updated_at: new Date(),
                },
            });
        }
        else if (user.is_phone_verified === 0) {
            user = await this.prisma.users.update({
                where: { id: user.id },
                data: { is_phone_verified: 1 },
            });
        }
        const accessToken = await this.userAccessTokenService.generateAccessToken(user);
        return {
            token: accessToken,
            is_phone_verified: 1,
            is_email_verified: 1,
            is_personal_info: user.f_name ? 1 : 0,
            login_type: 'otp',
            email: user.email ?? null,
        };
    }
};
exports.UserAuthService = UserAuthService;
exports.UserAuthService = UserAuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        user_access_token_service_1.UserAccessTokenService])
], UserAuthService);
//# sourceMappingURL=user-auth.service.js.map