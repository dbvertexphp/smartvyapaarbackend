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
exports.AuthExtraV1Controller = void 0;
const common_1 = require("@nestjs/common");
const bcrypt = __importStar(require("bcryptjs"));
const prisma_service_1 = require("../../../prisma/prisma.service");
const user_access_token_service_1 = require("../../../user/auth/V1/token/user-access-token.service");
const api_v1_helpers_1 = require("../common/api-v1.helpers");
let AuthExtraV1Controller = class AuthExtraV1Controller {
    prisma;
    tokenService;
    constructor(prisma, tokenService) {
        this.prisma = prisma;
        this.tokenService = tokenService;
    }
    async generateRefCode(userId) {
        const prefix = 'SV';
        for (let i = 0; i < 10; i++) {
            const code = `${prefix}${Math.floor(100000 + Math.random() * 900000)}`;
            const exists = await this.prisma.users.findFirst({
                where: { ref_code: code },
            });
            if (!exists)
                return code;
        }
        return `REF${userId ?? Date.now()}`;
    }
    async mergeGuestCart(userId, guestId) {
        if (!guestId || !/^\d+$/.test(String(guestId)))
            return;
        await this.prisma.carts.updateMany({
            where: { user_id: BigInt(guestId), is_guest: 1 },
            data: { user_id: userId, is_guest: 0, updated_at: new Date() },
        });
    }
    async getReferredUsers(body, res) {
        if (!body?.user_id) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('user_id', 'The user id field is required.'));
        }
        const refUserId = BigInt(body.user_id);
        let rows = [];
        try {
            rows = await this.prisma.$queryRaw `
        SELECT u.f_name, u.l_name
        FROM user_refer_use uru
        INNER JOIN users u ON uru.user_id = u.id
        WHERE uru.ref_user_id = ${refUserId}
      `;
        }
        catch {
            const refUsers = await this.prisma.users.findMany({
                where: { ref_by: refUserId },
                select: { f_name: true, l_name: true },
            });
            rows = refUsers;
        }
        const data = rows.map((r) => ({
            name: `${r.f_name || ''} ${r.l_name || ''}`.trim(),
            earning: '₹ 5.00',
        }));
        return res.status(200).json({
            message: 'Referred users fetched successfully',
            data,
        });
    }
    async firebaseVerifyToken(body, res) {
        if (!body?.session_info ||
            !body?.phone ||
            !body?.otp ||
            !['manual', 'otp'].includes(body?.login_type)) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'session_info, phone, otp, and login_type (manual|otp) are required.'));
        }
        const webKeyRow = await this.prisma.business_settings.findFirst({
            where: { key: 'firebase_web_api_key' },
        });
        const webApiKey = webKeyRow?.value || '';
        try {
            const fbRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=${encodeURIComponent(webApiKey)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sessionInfo: body.session_info,
                    phoneNumber: body.phone,
                    code: body.otp,
                }),
            });
            const fbJson = await fbRes.json();
            if (fbJson?.error) {
                return res
                    .status(403)
                    .json((0, api_v1_helpers_1.apiError)('403', fbJson.error.message || 'Firebase verification failed'));
            }
        }
        catch (e) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('403', e?.message || 'Firebase verification request failed'));
        }
        const now = new Date();
        let user = await this.prisma.users.findFirst({
            where: { phone: body.phone },
        });
        if (user && body.login_type === 'manual') {
            if (user.is_phone_verified) {
                return res
                    .status(200)
                    .json({ message: 'Phone number is already verified' });
            }
            user = await this.prisma.users.update({
                where: { id: user.id },
                data: { is_phone_verified: 1, login_medium: 'otp', updated_at: now },
            });
            const isPersonalInfo = user.f_name ? 1 : 0;
            const token = isPersonalInfo
                ? await this.tokenService.generateAccessToken(user)
                : null;
            if (token && body.guest_id)
                await this.mergeGuestCart(user.id, body.guest_id);
            return res.status(200).json({
                token,
                is_phone_verified: 1,
                is_email_verified: 1,
                is_personal_info: isPersonalInfo,
                is_exist_user: null,
                login_type: body.login_type,
                email: user.email || null,
            });
        }
        if (body.login_type === 'otp') {
            if (user && user.is_phone_verified === 0 && user.is_from_pos === 0) {
                return res.status(200).json({
                    token: null,
                    is_phone_verified: 1,
                    is_email_verified: 1,
                    is_personal_info: 1,
                    is_exist_user: {
                        id: Number(user.id),
                        name: `${user.f_name || ''} ${user.l_name || ''}`.trim(),
                        image: user.image,
                    },
                    login_type: 'otp',
                    email: user.email || null,
                });
            }
            if (!user) {
                const hashed = await bcrypt.hash(String(body.phone), 10);
                user = await this.prisma.users.create({
                    data: {
                        phone: body.phone,
                        password: hashed,
                        is_phone_verified: 1,
                        login_medium: 'otp',
                        status: 1,
                        created_at: now,
                        updated_at: now,
                    },
                });
                const refCode = await this.generateRefCode(user.id);
                user = await this.prisma.users.update({
                    where: { id: user.id },
                    data: { ref_code: refCode },
                });
            }
            const isPersonalInfo = user.f_name ? 1 : 0;
            const token = isPersonalInfo
                ? await this.tokenService.generateAccessToken(user)
                : null;
            if (token && body.guest_id)
                await this.mergeGuestCart(user.id, body.guest_id);
            return res.status(200).json({
                token,
                is_phone_verified: 1,
                is_email_verified: 1,
                is_personal_info: isPersonalInfo,
                is_exist_user: null,
                login_type: 'otp',
                email: user.email || null,
            });
        }
        return res.status(404).json({ message: 'Not found' });
    }
    async customerLoginFromDrivemond(body, res) {
        if (!body?.phone || !body?.token || String(body.token).length < 6) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'phone and token (min 6 chars) are required.'));
        }
        const extRows = await this.prisma.external_configurations.findMany({
            where: {
                key: {
                    in: [
                        'activation_mode',
                        'drivemond_base_url',
                        'drivemond_token',
                        'system_self_token',
                    ],
                },
            },
        });
        const extMap = Object.fromEntries(extRows.map((r) => [r.key, r.value]));
        if (extMap['activation_mode'] !== '1' || !extMap['drivemond_base_url']) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('external_config_404', 'External configuration not found'));
        }
        let user = await this.prisma.users.findFirst({
            where: { phone: body.phone },
        });
        if (!user) {
            try {
                const resp = await fetch(`${extMap['drivemond_base_url']}/api/customer/get-data`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${body.token}`,
                    },
                    body: JSON.stringify({
                        token: extMap['drivemond_token'],
                        external_base_url: process.env.APP_URL || 'http://localhost:5000',
                        external_token: extMap['system_self_token'],
                    }),
                });
                if (!resp.ok) {
                    return res
                        .status(403)
                        .json((0, api_v1_helpers_1.apiError)('drivemond_user_404', 'Drivemond user not found'));
                }
                const json = await resp.json();
                if (!json?.status) {
                    return res
                        .status(403)
                        .json((0, api_v1_helpers_1.apiError)('drivemond_external_configuration_402', 'Drivemond external authentication failed'));
                }
                const dm = json.data;
                if (dm.email) {
                    const emailDup = await this.prisma.users.findFirst({
                        where: { email: dm.email },
                    });
                    if (emailDup) {
                        return res
                            .status(403)
                            .json((0, api_v1_helpers_1.apiError)('email_unique_402', 'Email already exists, Please update mart email and switch'));
                    }
                }
                const now = new Date();
                user = await this.prisma.users.create({
                    data: {
                        f_name: dm.first_name || '',
                        l_name: dm.last_name || '',
                        email: dm.email || null,
                        phone: dm.phone,
                        password: dm.password || (await bcrypt.hash(dm.phone, 10)),
                        is_phone_verified: dm.phone_verified_at ? 1 : 0,
                        status: 1,
                        created_at: now,
                        updated_at: now,
                    },
                });
                const refCode = await this.generateRefCode(user.id);
                user = await this.prisma.users.update({
                    where: { id: user.id },
                    data: { ref_code: refCode },
                });
            }
            catch {
                return res
                    .status(403)
                    .json((0, api_v1_helpers_1.apiError)('drivemond_user_404', 'Drivemond user not found'));
            }
        }
        if (!user.status) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('auth-003', 'Your account is blocked'));
        }
        if (!user.ref_code) {
            const refCode = await this.generateRefCode(user.id);
            await this.prisma.users.update({
                where: { id: user.id },
                data: { ref_code: refCode },
            });
        }
        const token = await this.tokenService.generateAccessToken(user);
        return res
            .status(200)
            .json({ token, is_phone_verified: user.is_phone_verified });
    }
    async resetPasswordRequest(body, res) {
        if (!body?.phone) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('phone', 'The phone field is required.'));
        }
        const customer = await this.prisma.users.findFirst({
            where: { phone: body.phone },
        });
        if (!customer) {
            return res
                .status(404)
                .json((0, api_v1_helpers_1.apiError)('not-found', 'Phone number not found!'));
        }
        const fbSetting = await this.prisma.business_settings.findFirst({
            where: { key: 'firebase_otp_verification' },
        });
        if (fbSetting?.value === '1') {
            return res.status(200).json({ message: 'OTP sent successfully' });
        }
        const now = new Date();
        const existing = await this.prisma
            .$queryRaw `
      SELECT created_at FROM password_resets WHERE phone = ${customer.phone} LIMIT 1
    `;
        if (existing[0]?.created_at) {
            const diffSec = Math.floor((now.getTime() - new Date(existing[0].created_at).getTime()) / 1000);
            if (diffSec < 60) {
                return res
                    .status(405)
                    .json((0, api_v1_helpers_1.apiError)('otp', `Please try again after ${60 - diffSec} seconds`));
            }
        }
        const isTest = process.env.APP_MODE === 'test';
        const token = isTest
            ? '123456'
            : String(Math.floor(100000 + Math.random() * 900000));
        await this.prisma
            .$executeRaw `DELETE FROM password_resets WHERE phone = ${customer.phone}`;
        await this.prisma.$executeRaw `
      INSERT INTO password_resets (email, token, created_at, phone, otp_hit_count, is_temp_blocked)
      VALUES (${customer.email || ''}, ${token}, ${now}, ${customer.phone}, 0, 0)
    `;
        if (!isTest && customer.phone) {
            const digits = customer.phone.replace(/\D/g, '');
            const mobile = digits.length === 10 ? `91${digits}` : digits;
            try {
                await fetch('https://control.msg91.com/api/v5/flow/', {
                    method: 'POST',
                    headers: {
                        authkey: process.env.MSG91_AUTH_KEY || '438682A3UalGNYdf67936916P1',
                        'content-type': 'application/json',
                    },
                    body: JSON.stringify({
                        template_id: process.env.MSG91_TEMPLATE_ID || '682c9455d6fc050fb51dcbe2',
                        short_url: '0',
                        recipients: [{ mobiles: mobile, var: String(token) }],
                    }),
                });
            }
            catch { }
        }
        return res.status(200).json({
            message: isTest ? 'Use test OTP' : 'OTP successfully sent to your phone',
        });
    }
    async verifyToken(body, res) {
        if (!body?.phone || !body?.reset_token) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'phone and reset_token are required.'));
        }
        const user = await this.prisma.users.findFirst({
            where: { phone: body.phone },
        });
        if (!user) {
            return res
                .status(404)
                .json((0, api_v1_helpers_1.apiError)('not-found', 'Phone number not found!'));
        }
        if (process.env.APP_MODE === 'test') {
            if (String(body.reset_token) === '123456') {
                return res.status(200).json({ message: 'OTP found, you can proceed' });
            }
            return res.status(400).json((0, api_v1_helpers_1.apiError)('invalid', 'Invalid OTP.'));
        }
        const matched = await this.prisma.$queryRaw `
      SELECT token FROM password_resets WHERE phone = ${user.phone} AND token = ${String(body.reset_token)} LIMIT 1
    `;
        if (matched.length > 0) {
            return res.status(200).json({ message: 'OTP found, you can proceed' });
        }
        const existing = await this.prisma.$queryRaw `
      SELECT otp_hit_count, is_temp_blocked, temp_block_time, created_at
      FROM password_resets WHERE phone = ${user.phone} LIMIT 1
    `;
        const now = new Date();
        if (existing[0]) {
            const row = existing[0];
            if (row.temp_block_time) {
                const diff = Math.floor((now.getTime() - new Date(row.temp_block_time).getTime()) / 1000);
                if (diff <= 600) {
                    return res
                        .status(405)
                        .json((0, api_v1_helpers_1.apiError)('otp_block_time', `Please try again after ${600 - diff} seconds`));
                }
            }
            if (Number(row.otp_hit_count || 0) >= 5 && row.is_temp_blocked === 0) {
                await this.prisma.$executeRaw `
          UPDATE password_resets SET is_temp_blocked = 1, temp_block_time = ${now} WHERE phone = ${user.phone}
        `;
                return res
                    .status(405)
                    .json((0, api_v1_helpers_1.apiError)('otp_temp_blocked', 'Too many attempts'));
            }
            await this.prisma.$executeRaw `
        UPDATE password_resets SET otp_hit_count = COALESCE(otp_hit_count, 0) + 1 WHERE phone = ${user.phone}
      `;
        }
        return res.status(400).json((0, api_v1_helpers_1.apiError)('invalid', 'Invalid OTP.'));
    }
    async resetPasswordSubmit(body, res) {
        if (!body?.phone ||
            !body?.reset_token ||
            !body?.password ||
            !body?.confirm_password) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'phone, reset_token, password, and confirm_password are required.'));
        }
        if (String(body.password).length < 8) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('password', 'Password must be at least 8 characters.'));
        }
        if (body.password !== body.confirm_password) {
            return res
                .status(401)
                .json((0, api_v1_helpers_1.apiError)('mismatch', 'Password did not match!'));
        }
        const user = await this.prisma.users.findFirst({
            where: { phone: body.phone },
        });
        if (!user) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('phone', 'The selected phone is invalid.'));
        }
        const isTestMatch = process.env.APP_MODE === 'test' && String(body.reset_token) === '123456';
        if (!isTestMatch) {
            const matched = await this.prisma.$queryRaw `
        SELECT token FROM password_resets WHERE phone = ${user.phone} AND token = ${String(body.reset_token)} LIMIT 1
      `;
            if (!matched.length) {
                return res.status(400).json((0, api_v1_helpers_1.apiError)('invalid', 'Invalid OTP'));
            }
            await this.prisma
                .$executeRaw `DELETE FROM password_resets WHERE phone = ${user.phone}`;
        }
        const hashed = await bcrypt.hash(String(body.confirm_password), 10);
        await this.prisma.users.update({
            where: { id: user.id },
            data: { password: hashed, updated_at: new Date() },
        });
        return res.status(200).json({ message: 'Password changed successfully.' });
    }
    async firebaseResetPassword(body, res) {
        if (!body?.sessionInfo || !body?.phoneNumber || !body?.code) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'sessionInfo, phoneNumber, and code are required.'));
        }
        const webKeyRow = await this.prisma.business_settings.findFirst({
            where: { key: 'firebase_web_api_key' },
        });
        try {
            const fbRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=${encodeURIComponent(webKeyRow?.value || '')}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sessionInfo: body.sessionInfo,
                    phoneNumber: body.phoneNumber,
                    code: body.code,
                }),
            });
            const fbJson = await fbRes.json();
            if (fbJson?.error) {
                return res
                    .status(403)
                    .json((0, api_v1_helpers_1.apiError)('403', fbJson.error.message || 'Firebase verification failed'));
            }
        }
        catch (e) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('403', e?.message || 'Firebase verification failed'));
        }
        const user = await this.prisma.users.findFirst({
            where: { phone: body.phoneNumber },
        });
        if (!user)
            return res.status(404).json({ message: 'Not found' });
        const now = new Date();
        if (Number(body.is_reset_token) === 1) {
            await this.prisma
                .$executeRaw `DELETE FROM password_resets WHERE phone = ${user.phone}`;
            await this.prisma.$executeRaw `
        INSERT INTO password_resets (email, token, created_at, phone, otp_hit_count, is_temp_blocked)
        VALUES (${user.email || ''}, ${String(body.code)}, ${now}, ${user.phone}, 0, 0)
      `;
            return res.status(200).json({ message: 'OTP found, you can proceed' });
        }
        if (user.is_phone_verified) {
            return res
                .status(200)
                .json({ message: 'Phone number is already verified' });
        }
        await this.prisma.users.update({
            where: { id: user.id },
            data: { is_phone_verified: 1, updated_at: now },
        });
        return res
            .status(200)
            .json({ message: 'Phone number verified successfully', otp: 'inactive' });
    }
    async verifySocialProvider(medium, token, uniqueId, idToken) {
        if (medium === 'google') {
            const url = idToken
                ? `https://www.googleapis.com/oauth2/v3/tokeninfo?id_token=${encodeURIComponent(token)}`
                : `https://www.googleapis.com/oauth2/v3/userinfo?access_token=${encodeURIComponent(token)}`;
            const r = await fetch(url);
            if (!r.ok)
                throw new common_1.BadRequestException('Invalid Google token');
            return r.json();
        }
        if (medium === 'facebook') {
            const url = `https://graph.facebook.com/${encodeURIComponent(uniqueId)}?access_token=${encodeURIComponent(token)}&fields=name,email`;
            const r = await fetch(url);
            if (!r.ok)
                throw new common_1.BadRequestException('Invalid Facebook token');
            return r.json();
        }
        return null;
    }
    async socialLogin(body, res) {
        if (!body?.token ||
            !body?.unique_id ||
            !['google', 'facebook', 'apple'].includes(body?.medium)) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'token, unique_id, and medium (google|facebook|apple) are required.'));
        }
        let data = {};
        try {
            if (body.medium === 'apple') {
                const userByTemp = await this.prisma.users.findFirst({
                    where: { temp_token: body.unique_id },
                });
                data = { email: body.email || userByTemp?.email };
            }
            else {
                data = await this.verifySocialProvider(body.medium, body.token, body.unique_id, body.id_token === true);
            }
        }
        catch (e) {
            return res
                .status(403)
                .json({ error: 'wrong credential.', message: e?.message });
        }
        const email = data?.email || body.email;
        if (!email)
            return res.status(403).json({ error: 'Email does not match' });
        const user = await this.prisma.users.findFirst({ where: { email } });
        if (!user) {
            return res.status(200).json({ token: null, is_phone_verified: 0 });
        }
        if (!user.status) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('auth-003', 'Your account is blocked'));
        }
        if (!user.ref_code) {
            const refCode = await this.generateRefCode(user.id);
            await this.prisma.users.update({
                where: { id: user.id },
                data: { ref_code: refCode },
            });
        }
        const jwt = await this.tokenService.generateAccessToken(user);
        return res.status(200).json({
            token: jwt,
            is_phone_verified: user.is_phone_verified,
            phone: user.phone,
        });
    }
    async socialRegister(body, res) {
        if (!body?.token ||
            !body?.unique_id ||
            !body?.phone ||
            !['google', 'facebook', 'apple'].includes(body?.medium)) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'token, unique_id, phone, and medium are required.'));
        }
        const phoneDup = await this.prisma.users.findFirst({
            where: { phone: body.phone },
        });
        if (phoneDup) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('phone', 'The phone has already been taken.'));
        }
        let data = {};
        try {
            if (body.medium === 'apple') {
                const existing = await this.prisma.users.findFirst({
                    where: { temp_token: body.unique_id },
                });
                data = {
                    email: existing?.email || body.email,
                    name: body.email?.split('@')[0] || 'User',
                };
            }
            else {
                data = await this.verifySocialProvider(body.medium, body.token, body.unique_id, body.id_token === true);
            }
        }
        catch (e) {
            return res
                .status(403)
                .json({ error: 'wrong credential.', message: e?.message });
        }
        const email = data?.email || body.email;
        if (email) {
            const emailDup = await this.prisma.users.findFirst({ where: { email } });
            if (emailDup) {
                return res
                    .status(403)
                    .json((0, api_v1_helpers_1.apiError)('auth-004', 'Email already exists'));
            }
        }
        const parts = String(data?.name || email?.split('@')[0] || 'User')
            .trim()
            .split(/\s+/);
        const fName = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0];
        const lName = parts.length > 1 ? parts[parts.length - 1] : '';
        const pk = String(data?.id || data?.kid || data?.sub || body.unique_id);
        const now = new Date();
        let refBy = null;
        if (body.ref_code) {
            const refUser = await this.prisma.users.findFirst({
                where: { ref_code: body.ref_code },
            });
            if (!refUser)
                return res
                    .status(405)
                    .json((0, api_v1_helpers_1.apiError)('ref_code', 'Referrer code not found'));
            refBy = refUser.id;
        }
        const user = await this.prisma.users.create({
            data: {
                f_name: fName,
                l_name: lName,
                email: email || null,
                phone: body.phone,
                password: await bcrypt.hash(pk, 10),
                login_medium: body.medium,
                social_id: pk,
                ref_by: refBy,
                status: 1,
                created_at: now,
                updated_at: now,
            },
        });
        const refCode = await this.generateRefCode(user.id);
        await this.prisma.users.update({
            where: { id: user.id },
            data: { ref_code: refCode },
        });
        const jwt = await this.tokenService.generateAccessToken(user);
        return res
            .status(200)
            .json({ token: jwt, is_phone_verified: user.is_phone_verified });
    }
};
exports.AuthExtraV1Controller = AuthExtraV1Controller;
__decorate([
    (0, common_1.Post)('get-referred-users'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "getReferredUsers", null);
__decorate([
    (0, common_1.Post)('firebase-verify-token'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "firebaseVerifyToken", null);
__decorate([
    (0, common_1.Post)('external-login'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "customerLoginFromDrivemond", null);
__decorate([
    (0, common_1.Post)('forgot-password'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "resetPasswordRequest", null);
__decorate([
    (0, common_1.Post)('verify-token'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "verifyToken", null);
__decorate([
    (0, common_1.Put)('reset-password'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "resetPasswordSubmit", null);
__decorate([
    (0, common_1.Put)('firebase-reset-password'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "firebaseResetPassword", null);
__decorate([
    (0, common_1.Post)('social-login'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "socialLogin", null);
__decorate([
    (0, common_1.Post)('social-register'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthExtraV1Controller.prototype, "socialRegister", null);
exports.AuthExtraV1Controller = AuthExtraV1Controller = __decorate([
    (0, common_1.Controller)('v1/auth'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        user_access_token_service_1.UserAccessTokenService])
], AuthExtraV1Controller);
//# sourceMappingURL=auth-extra-v1.controller.js.map