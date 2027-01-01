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
    async getDm(authHeader, queryToken) {
        const raw = (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined) ||
            (queryToken ? String(queryToken).trim() : undefined);
        if (!raw) {
            throw new common_1.UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
        }
        try {
            const payload = await this.jwtService.verifyAsync(raw, {
                secret: this.configService.get('JWT_SECRET'),
            });
            if (payload?.role === 'delivery_man' && payload?.sub) {
                const dm = await this.prisma.delivery_men.findUnique({ where: { id: BigInt(payload.sub) } });
                if (dm)
                    return dm;
            }
        }
        catch {
        }
        const byToken = await this.prisma.delivery_men.findFirst({ where: { auth_token: raw } });
        if (byToken)
            return byToken;
        throw new common_1.UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
    }
    async login(body) {
        const dm = body.phone
            ? await this.prisma.delivery_men.findFirst({ where: { phone: body.phone.trim() } })
            : await this.prisma.delivery_men.findFirst({
                where: { email: { equals: (body.email || '').trim(), mode: 'insensitive' } },
            });
        if (!dm || !(await this.compareLaravelPassword(body.password || '', dm.password))) {
            throw new common_1.UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
        }
        const token = await this.jwtService.signAsync({ sub: String(dm.id), phone: dm.phone, role: 'delivery_man' }, { secret: this.configService.get('JWT_SECRET'), expiresIn: '30d' });
        await this.prisma.delivery_men.update({
            where: { id: dm.id },
            data: { auth_token: token.slice(0, 255), updated_at: new Date() },
        });
        return {
            token,
            topic: dm.zone_id ? `zone_${dm.zone_id}_delivery_man` : 'all_zone_delivery_man',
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
    async register(body) {
        if (!body?.f_name || !body?.phone || !body?.email || !body?.password) {
            throw new common_1.BadRequestException({ errors: [{ code: 'validation', message: 'f_name, phone, email, and password are required.' }] });
        }
        const existing = await this.prisma.delivery_men.findFirst({
            where: { OR: [{ phone: String(body.phone).trim() }, { email: String(body.email).trim() }] },
        });
        if (existing) {
            throw new common_1.BadRequestException({ errors: [{ code: 'exists', message: 'Phone or email already registered.' }] });
        }
        const hashed = await bcrypt.hash(String(body.password), 10);
        const created = await this.prisma.delivery_men.create({
            data: {
                f_name: String(body.f_name).trim(),
                l_name: String(body.l_name || '').trim(),
                phone: String(body.phone).trim(),
                email: String(body.email).trim(),
                identity_number: String(body.identity_number || ''),
                identity_type: String(body.identity_type || 'nid'),
                identity_image: JSON.stringify(body.identity_image || []),
                image: body.image || null,
                password: hashed,
                zone_id: body.zone_id ? BigInt(body.zone_id) : null,
                vehicle_id: body.vehicle_id ? BigInt(body.vehicle_id) : null,
                earning: body.earning !== undefined ? Number(body.earning) : 1,
                status: 0,
                active: 0,
                application_status: 'pending',
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Successfully registered as delivery man', id: Number(created.id) };
    }
    async sendOtpOnPhoneNumber(body) {
        const phone = String(body?.phone || '').trim();
        if (!phone)
            throw new common_1.BadRequestException({ errors: [{ code: 'phone', message: 'Phone number is required.' }] });
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        await this.prisma.phone_verifications.upsert({
            where: { phone },
            update: { token: otp, otp_hit_count: 0, is_blocked: 0, is_temp_blocked: 0, updated_at: new Date() },
            create: { phone, token: otp, created_at: new Date(), updated_at: new Date() },
        });
        return { message: 'OTP sent successfully', phone };
    }
    async testOtp() {
        return { message: 'OTP service is active' };
    }
    async forgotPassword(body) {
        const phone = String(body?.phone || '').trim();
        const dm = phone
            ? await this.prisma.delivery_men.findFirst({ where: { phone } })
            : await this.prisma.delivery_men.findFirst({ where: { email: String(body?.email || '').trim() } });
        if (!dm)
            throw new common_1.NotFoundException({ errors: [{ code: 'not-found', message: 'Phone number not found!' }] });
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        const resetEmail = dm.email || dm.phone;
        await this.prisma.$executeRaw `INSERT INTO password_resets (email, token, created_at) VALUES (${resetEmail}, ${otp}, NOW())`;
        return { message: 'OTP sent successfully.' };
    }
    async verifyToken(body) {
        const token = String(body?.reset_token || '').trim();
        const rows = await this.prisma.$queryRaw `SELECT email FROM password_resets WHERE token = ${token} LIMIT 1`;
        if (!rows.length)
            throw new common_1.BadRequestException({ errors: [{ code: 'reset_token', message: 'Invalid OTP.' }] });
        return { message: 'OTP found, you can proceed' };
    }
    async firebaseVerifyToken(body) {
        if (!body?.phone)
            throw new common_1.BadRequestException({ errors: [{ code: 'phone', message: 'Phone is required.' }] });
        return { message: 'OTP verified successfully' };
    }
    async resetPassword(body) {
        if (!body?.password || body.password !== body.confirm_password) {
            throw new common_1.BadRequestException({ errors: [{ code: 'mismatch', message: 'Password did not match.' }] });
        }
        const dm = body.phone
            ? await this.prisma.delivery_men.findFirst({ where: { phone: String(body.phone).trim() } })
            : await this.prisma.delivery_men.findFirst({ where: { email: String(body.email || '').trim() } });
        if (!dm)
            throw new common_1.NotFoundException({ errors: [{ code: 'not-found', message: 'Delivery man not found!' }] });
        const hashed = await bcrypt.hash(String(body.password), 10);
        await this.prisma.delivery_men.update({ where: { id: dm.id }, data: { password: hashed, updated_at: new Date() } });
        return { message: 'Password changed successfully.' };
    }
    async profile(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        const [wallet, zone, reviews] = await Promise.all([
            this.prisma.delivery_man_wallets.findFirst({ where: { delivery_man_id: dm.id } }),
            dm.zone_id ? this.prisma.zones.findUnique({ where: { id: dm.zone_id }, select: { id: true, name: true } }) : null,
            this.prisma.d_m_reviews.aggregate({ where: { delivery_man_id: dm.id }, _avg: { rating: true }, _count: { id: true } }),
        ]);
        return {
            ...dm,
            id: Number(dm.id),
            zone_id: dm.zone_id ? Number(dm.zone_id) : null,
            zone_name: zone?.name || null,
            avg_rating: Number(reviews._avg.rating || 0),
            rating_count: reviews._count.id,
            balance: Number(wallet?.total_earning || 0) - Number(wallet?.total_withdrawn || 0),
            total_earning: Number(wallet?.total_earning || 0),
            cash_in_hands: Number(wallet?.collected_cash || 0),
            total_withdrawn: Number(wallet?.total_withdrawn || 0),
            pending_withdraw: Number(wallet?.pending_withdraw || 0),
        };
    }
    async getNotifications(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        return this.prisma.user_notifications.findMany({
            where: { delivery_man_id: dm.id },
            orderBy: { id: 'desc' },
            take: 100,
        });
    }
    async updateProfile(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        const data = { updated_at: new Date() };
        if (body?.f_name)
            data.f_name = String(body.f_name).trim();
        if (body?.l_name !== undefined)
            data.l_name = String(body.l_name).trim();
        if (body?.email)
            data.email = String(body.email).trim();
        if (body?.password)
            data.password = await bcrypt.hash(String(body.password), 10);
        await this.prisma.delivery_men.update({ where: { id: dm.id }, data });
        return { message: 'successfully updated!' };
    }
    async activeStatus(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        const next = dm.active === 1 ? 0 : 1;
        await this.prisma.delivery_men.update({ where: { id: dm.id }, data: { active: next, updated_at: new Date() } });
        return { message: 'Active status updated', active: next };
    }
    async updateFcmToken(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        await this.prisma.delivery_men.update({
            where: { id: dm.id },
            data: { fcm_token: body?.fcm_token || null, updated_at: new Date() },
        });
        return { message: 'successfully updated!' };
    }
    async removeAccount(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        const ongoing = await this.prisma.orders.count({
            where: { delivery_man_id: dm.id, order_status: { in: ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'] } },
        });
        if (ongoing > 0) {
            throw new common_1.BadRequestException({ errors: [{ code: 'ongoing-order', message: 'You cannot delete your account while having ongoing orders.' }] });
        }
        await this.prisma.delivery_men.update({ where: { id: dm.id }, data: { status: 0, active: 0, auth_token: null, updated_at: new Date() } });
        return { message: 'Account removed successfully' };
    }
    async currentOrders(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        return this.prisma.orders.findMany({
            where: {
                delivery_man_id: dm.id,
                order_status: { in: ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'] },
            },
            orderBy: { id: 'desc' },
        });
    }
    async latestOrders(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        return this.prisma.orders.findMany({
            where: {
                delivery_man_id: null,
                ...(dm.zone_id ? { zone_id: dm.zone_id } : {}),
                order_status: { in: ['pending', 'confirmed', 'processing', 'handover'] },
            },
            orderBy: { id: 'desc' },
            take: 50,
        });
    }
    async allOrders(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        return this.prisma.orders.findMany({
            where: { delivery_man_id: dm.id },
            orderBy: { id: 'desc' },
            take: 100,
        });
    }
    async getOrderDetails(auth, qToken, orderId) {
        await this.getDm(auth, qToken);
        if (!orderId)
            throw new common_1.BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
        return this.prisma.order_details.findMany({ where: { order_id: BigInt(orderId) } });
    }
    async getOrder(auth, qToken, orderId) {
        const dm = await this.getDm(auth, qToken);
        if (!orderId)
            throw new common_1.BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
        const order = await this.prisma.orders.findFirst({ where: { id: BigInt(orderId) } });
        if (!order)
            throw new common_1.NotFoundException({ errors: [{ code: 'order', message: 'Order not found' }] });
        const [store, customer, details] = await Promise.all([
            order.store_id ? this.prisma.stores.findUnique({ where: { id: order.store_id } }) : null,
            order.user_id ? this.prisma.users.findUnique({ where: { id: order.user_id }, select: { id: true, f_name: true, l_name: true, phone: true, email: true, image: true } }) : null,
            this.prisma.order_details.findMany({ where: { order_id: order.id } }),
        ]);
        return { ...order, store, customer, details, delivery_man_id: order.delivery_man_id || dm.id };
    }
    async acceptOrder(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        if (!body?.order_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
        const order = await this.prisma.orders.findUnique({ where: { id: BigInt(body.order_id) } });
        if (!order || order.delivery_man_id) {
            throw new common_1.BadRequestException({ errors: [{ code: 'order', message: 'Order already assigned or not found.' }] });
        }
        await this.prisma.orders.update({
            where: { id: order.id },
            data: { delivery_man_id: dm.id, order_status: 'accepted', accepted: new Date(), updated_at: new Date() },
        });
        return { message: 'Order accepted successfully' };
    }
    async updateOrderStatus(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        if (!body?.order_id || !body?.status) {
            throw new common_1.BadRequestException({ errors: [{ code: 'validation', message: 'order_id and status are required' }] });
        }
        const now = new Date();
        const data = { order_status: body.status, updated_at: now };
        if (body.status === 'picked_up')
            data.picked_up = now;
        if (body.status === 'delivered')
            data.delivered = now;
        if (body.status === 'canceled')
            data.canceled = now;
        const updated = await this.prisma.orders.updateMany({
            where: { id: BigInt(body.order_id), delivery_man_id: dm.id },
            data,
        });
        return { message: 'Order status updated', updated: updated.count };
    }
    async updatePaymentStatus(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        await this.prisma.orders.updateMany({
            where: { id: BigInt(body?.order_id || 0), delivery_man_id: dm.id },
            data: { payment_status: body?.status || 'paid', updated_at: new Date() },
        });
        return { message: 'Payment status updated' };
    }
    async sendOrderOtp(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        const otp = String(Math.floor(1000 + Math.random() * 9000));
        await this.prisma.orders.updateMany({
            where: { id: BigInt(body?.order_id || 0), delivery_man_id: dm.id },
            data: { otp, updated_at: new Date() },
        });
        return { message: 'OTP sent successfully' };
    }
    async recordLocationData(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        const now = new Date();
        await this.prisma.delivery_histories.create({
            data: {
                delivery_man_id: dm.id,
                order_id: body?.order_id ? BigInt(body.order_id) : null,
                longitude: String(body?.longitude ?? ''),
                latitude: String(body?.latitude ?? ''),
                location: String(body?.location ?? ''),
                time: now,
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'location recorded' };
    }
    async orderDeliveryHistory(auth, qToken, orderId) {
        const dm = await this.getDm(auth, qToken);
        return this.prisma.delivery_histories.findMany({
            where: {
                delivery_man_id: dm.id,
                ...(orderId ? { order_id: BigInt(orderId) } : {}),
            },
            orderBy: { id: 'desc' },
            take: 100,
        });
    }
    async withdrawMethodList(auth, qToken) {
        await this.getDm(auth, qToken);
        return this.prisma.withdrawal_methods.findMany({ where: { is_active: 1 }, orderBy: { id: 'desc' } });
    }
    async disbursementReport(auth, qToken, limit = '10', offset = '1') {
        const dm = await this.getDm(auth, qToken);
        const take = Math.max(1, Number(limit) || 10);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const [total, rows] = await Promise.all([
            this.prisma.disbursement_details.count({ where: { delivery_man_id: dm.id } }),
            this.prisma.disbursement_details.findMany({ where: { delivery_man_id: dm.id }, orderBy: { id: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, disbursements: rows };
    }
    async dmWithdrawMethods(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        const methods = await this.prisma.disbursement_withdrawal_methods.findMany({
            where: { delivery_man_id: dm.id },
            orderBy: { id: 'desc' },
        });
        return { total_size: methods.length, methods };
    }
    async dmWithdrawMethodStore(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        const created = await this.prisma.disbursement_withdrawal_methods.create({
            data: {
                delivery_man_id: dm.id,
                withdrawal_method_id: BigInt(body?.withdraw_method_id || body?.withdrawal_method_id || 1),
                method_name: String(body?.method_name || 'Bank'),
                method_fields: typeof body?.method_fields === 'string' ? body.method_fields : JSON.stringify(body?.method_fields || body || {}),
                is_default: 0,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Withdrawal method added successfully', data: created };
    }
    async dmWithdrawMethodDefault(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        await this.prisma.disbursement_withdrawal_methods.updateMany({ where: { delivery_man_id: dm.id }, data: { is_default: 0 } });
        await this.prisma.disbursement_withdrawal_methods.updateMany({
            where: { id: BigInt(body?.id || 0), delivery_man_id: dm.id },
            data: { is_default: 1, updated_at: new Date() },
        });
        return { message: 'Default method updated successfully' };
    }
    async dmWithdrawMethodDelete(auth, qToken, qId, body) {
        const dm = await this.getDm(auth, qToken);
        const id = qId || body?.id;
        await this.prisma.disbursement_withdrawal_methods.deleteMany({ where: { id: BigInt(id || 0), delivery_man_id: dm.id } });
        return { message: 'Withdrawal method deleted successfully' };
    }
    async makePayment(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        const amount = Number(body?.amount || 0);
        if (amount <= 0)
            throw new common_1.BadRequestException({ errors: [{ code: 'amount', message: 'Valid amount is required.' }] });
        return { redirect_link: '', message: 'Payment initiated', delivery_man_id: Number(dm.id), amount };
    }
    async makeWalletAdjustment(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        const wallet = await this.prisma.delivery_man_wallets.findFirst({ where: { delivery_man_id: dm.id } });
        if (!wallet)
            throw new common_1.NotFoundException({ errors: [{ code: 'wallet', message: 'Wallet not found' }] });
        const balance = Number(wallet.total_earning) - Number(wallet.total_withdrawn);
        const cash = Number(wallet.collected_cash);
        const adjust = Math.min(balance, cash);
        if (adjust <= 0)
            throw new common_1.BadRequestException({ errors: [{ code: 'balance', message: 'Insufficient balance for adjustment.' }] });
        await this.prisma.delivery_man_wallets.update({
            where: { id: wallet.id },
            data: {
                collected_cash: cash - adjust,
                total_withdrawn: Number(wallet.total_withdrawn) + adjust,
                updated_at: new Date(),
            },
        });
        return { message: 'Wallet adjusted successfully', adjusted_amount: adjust };
    }
    async walletPaymentList(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        const transactions = await this.prisma.account_transactions.findMany({
            where: { from_type: 'deliveryman', from_id: dm.id },
            orderBy: { id: 'desc' },
            take: 100,
        });
        return { transactions };
    }
    async walletProvidedEarningList(auth, qToken) {
        const dm = await this.getDm(auth, qToken);
        const transactions = await this.prisma.provide_d_m_earnings.findMany({
            where: { delivery_man_id: dm.id },
            orderBy: { id: 'desc' },
            take: 100,
        });
        return { transactions };
    }
    async getOrCreateDmUserInfo(dm) {
        let info = await this.prisma.user_infos.findFirst({ where: { deliveryman_id: dm.id } });
        if (!info) {
            info = await this.prisma.user_infos.create({
                data: {
                    f_name: dm.f_name,
                    l_name: dm.l_name,
                    phone: dm.phone,
                    email: dm.email,
                    image: dm.image,
                    deliveryman_id: dm.id,
                    created_at: new Date(),
                    updated_at: new Date(),
                },
            });
        }
        return info;
    }
    async dmConversations(auth, qToken, limit = '10', offset = '1') {
        const dm = await this.getDm(auth, qToken);
        const info = await this.getOrCreateDmUserInfo(dm);
        const take = Math.max(1, Number(limit) || 10);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const where = { OR: [{ sender_id: info.id }, { receiver_id: info.id }] };
        const [total, conversations] = await Promise.all([
            this.prisma.conversations.count({ where }),
            this.prisma.conversations.findMany({ where, orderBy: { last_message_time: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, conversations };
    }
    async dmSearchConversations(auth, qToken, name = '') {
        const dm = await this.getDm(auth, qToken);
        const info = await this.getOrCreateDmUserInfo(dm);
        const conversations = await this.prisma.conversations.findMany({
            where: { OR: [{ sender_id: info.id }, { receiver_id: info.id }] },
            orderBy: { last_message_time: 'desc' },
            take: 50,
        });
        return { conversations, query: name };
    }
    async dmMessages(auth, qToken, convId, limit = '20', offset = '1') {
        await this.getDm(auth, qToken);
        if (!convId)
            return { total_size: 0, limit: Number(limit) || 20, offset: Number(offset) || 1, messages: [] };
        const take = Math.max(1, Number(limit) || 20);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const [total, messages] = await Promise.all([
            this.prisma.messages.count({ where: { conversation_id: BigInt(convId) } }),
            this.prisma.messages.findMany({ where: { conversation_id: BigInt(convId) }, orderBy: { id: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, messages };
    }
    async dmMessagesStore(auth, qToken, body) {
        const dm = await this.getDm(auth, qToken);
        const info = await this.getOrCreateDmUserInfo(dm);
        let convId = body?.conversation_id ? BigInt(body.conversation_id) : null;
        if (!convId) {
            const conv = await this.prisma.conversations.create({
                data: {
                    sender_id: info.id,
                    sender_type: 'delivery_man',
                    receiver_id: BigInt(body?.receiver_id || 1),
                    receiver_type: body?.receiver_type || 'customer',
                    unread_message_count: 1,
                    last_message_time: new Date(),
                    created_at: new Date(),
                    updated_at: new Date(),
                },
            });
            convId = conv.id;
        }
        const msg = await this.prisma.messages.create({
            data: {
                conversation_id: convId,
                sender_id: info.id,
                message: String(body?.message || ''),
                file: body?.file ? JSON.stringify(body.file) : null,
                is_seen: 0,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        await this.prisma.conversations.update({
            where: { id: convId },
            data: { last_message_id: msg.id, last_message_time: new Date(), updated_at: new Date() },
        });
        return { message: 'Message sent successfully', conversation_id: Number(convId), data: msg };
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
    (0, common_1.Post)('auth/delivery-man/store'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "register", null);
__decorate([
    (0, common_1.Post)('auth/delivery-man/sent_otp_on_phone_number'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "sendOtpOnPhoneNumber", null);
__decorate([
    (0, common_1.Get)('auth/delivery-man/send_otp'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "testOtp", null);
__decorate([
    (0, common_1.Post)('auth/delivery-man/forgot-password'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "forgotPassword", null);
__decorate([
    (0, common_1.Post)('auth/delivery-man/verify-token'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "verifyToken", null);
__decorate([
    (0, common_1.Post)('auth/delivery-man/firebase-verify-token'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "firebaseVerifyToken", null);
__decorate([
    (0, common_1.Put)('auth/delivery-man/reset-password'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "resetPassword", null);
__decorate([
    (0, common_1.Get)('delivery-man/profile'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "profile", null);
__decorate([
    (0, common_1.Get)('delivery-man/notifications'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "getNotifications", null);
__decorate([
    (0, common_1.Put)('delivery-man/update-profile'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "updateProfile", null);
__decorate([
    (0, common_1.Post)('delivery-man/update-active-status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "activeStatus", null);
__decorate([
    (0, common_1.Put)('delivery-man/update-fcm-token'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "updateFcmToken", null);
__decorate([
    (0, common_1.Delete)('delivery-man/remove-account'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "removeAccount", null);
__decorate([
    (0, common_1.Get)('delivery-man/current-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "currentOrders", null);
__decorate([
    (0, common_1.Get)('delivery-man/latest-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "latestOrders", null);
__decorate([
    (0, common_1.Get)('delivery-man/all-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "allOrders", null);
__decorate([
    (0, common_1.Get)('delivery-man/order-details'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('order_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "getOrderDetails", null);
__decorate([
    (0, common_1.Get)('delivery-man/order'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('order_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "getOrder", null);
__decorate([
    (0, common_1.Put)('delivery-man/accept-order'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "acceptOrder", null);
__decorate([
    (0, common_1.Put)('delivery-man/update-order-status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "updateOrderStatus", null);
__decorate([
    (0, common_1.Put)('delivery-man/update-payment-status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "updatePaymentStatus", null);
__decorate([
    (0, common_1.Put)('delivery-man/send-order-otp'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "sendOrderOtp", null);
__decorate([
    (0, common_1.Post)('delivery-man/record-location-data'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "recordLocationData", null);
__decorate([
    (0, common_1.Get)('delivery-man/order-delivery-history'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('order_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "orderDeliveryHistory", null);
__decorate([
    (0, common_1.Get)('delivery-man/get-withdraw-method-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "withdrawMethodList", null);
__decorate([
    (0, common_1.Get)('delivery-man/get-disbursement-report'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "disbursementReport", null);
__decorate([
    (0, common_1.Get)('delivery-man/withdraw-method/list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "dmWithdrawMethods", null);
__decorate([
    (0, common_1.Post)('delivery-man/withdraw-method/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "dmWithdrawMethodStore", null);
__decorate([
    (0, common_1.Post)('delivery-man/withdraw-method/make-default'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "dmWithdrawMethodDefault", null);
__decorate([
    (0, common_1.Delete)('delivery-man/withdraw-method/delete'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "dmWithdrawMethodDelete", null);
__decorate([
    (0, common_1.Post)('delivery-man/make-collected-cash-payment'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "makePayment", null);
__decorate([
    (0, common_1.Post)('delivery-man/make-wallet-adjustment'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "makeWalletAdjustment", null);
__decorate([
    (0, common_1.Get)('delivery-man/wallet-payment-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "walletPaymentList", null);
__decorate([
    (0, common_1.Get)('delivery-man/wallet-provided-earning-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "walletProvidedEarningList", null);
__decorate([
    (0, common_1.Get)('delivery-man/message/list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "dmConversations", null);
__decorate([
    (0, common_1.Get)('delivery-man/message/search-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('name')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "dmSearchConversations", null);
__decorate([
    (0, common_1.Get)('delivery-man/message/details'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('conversation_id')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "dmMessages", null);
__decorate([
    (0, common_1.Post)('delivery-man/message/send'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], DeliveryManController.prototype, "dmMessagesStore", null);
exports.DeliveryManController = DeliveryManController = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        config_1.ConfigService])
], DeliveryManController);
//# sourceMappingURL=delivery-man.controller.js.map