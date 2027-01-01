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
exports.VendorCoreV1Controller = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const multer_1 = require("multer");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const bcrypt = __importStar(require("bcryptjs"));
const prisma_service_1 = require("../../../prisma/prisma.service");
const vendor_v1_helper_1 = require("./vendor-v1.helper");
function savePublicStorageFile(folder, file) {
    if (!file?.buffer)
        return null;
    const dir = path.join(process.cwd(), 'storage', ...folder.split('/'));
    if (!fs.existsSync(dir))
        fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    const name = `${new Date().toISOString().slice(0, 10)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    fs.writeFileSync(path.join(dir, name), file.buffer);
    return name;
}
let VendorCoreV1Controller = class VendorCoreV1Controller {
    prisma;
    helper;
    constructor(prisma, helper) {
        this.prisma = prisma;
        this.helper = helper;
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
    async forgotPassword(body) {
        const email = String(body?.email || '').trim();
        const vendor = email
            ? await this.prisma.vendors.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } })
            : await this.prisma.vendors.findFirst({ where: { phone: String(body?.phone || '').trim() } });
        if (!vendor)
            throw new common_1.NotFoundException({ errors: [{ code: 'not-found', message: 'Email not found!' }] });
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        await this.prisma.$executeRaw `INSERT INTO password_resets (email, token, created_at) VALUES (${vendor.email}, ${otp}, NOW())`;
        return { message: 'OTP sent successfully.' };
    }
    async verifyToken(body) {
        const token = String(body?.reset_token || '').trim();
        const rows = await this.prisma.$queryRaw `SELECT email FROM password_resets WHERE token = ${token} LIMIT 1`;
        if (!rows.length)
            throw new common_1.BadRequestException({ errors: [{ code: 'reset_token', message: 'Invalid OTP.' }] });
        return { message: 'OTP found, you can proceed' };
    }
    async resetPassword(body) {
        if (!body?.password || body.password !== body.confirm_password) {
            throw new common_1.BadRequestException({ errors: [{ code: 'mismatch', message: 'Password did not match.' }] });
        }
        const vendor = await this.prisma.vendors.findFirst({
            where: { email: { equals: String(body?.email || '').trim(), mode: 'insensitive' } },
        });
        if (!vendor)
            throw new common_1.NotFoundException({ errors: [{ code: 'not-found', message: 'Vendor not found!' }] });
        await this.prisma.vendors.update({
            where: { id: vendor.id },
            data: { password: await bcrypt.hash(String(body.password), 10), updated_at: new Date() },
        });
        return { message: 'Password changed successfully.' };
    }
    async registerVendor(body, files) {
        if (!body?.f_name || !body?.email || !body?.phone || !body?.password || !body?.name) {
            throw new common_1.BadRequestException({ errors: [{ code: 'validation', message: 'f_name, email, phone, password, and store name are required.' }] });
        }
        const exists = await this.prisma.vendors.findFirst({
            where: { OR: [{ email: String(body.email).trim() }, { phone: String(body.phone).trim() }] },
        });
        if (exists)
            throw new common_1.BadRequestException({ errors: [{ code: 'exists', message: 'Email or phone already exists.' }] });
        const now = new Date();
        const logoFile = savePublicStorageFile('store', files?.logo?.[0]);
        const coverFile = savePublicStorageFile('store/cover', files?.cover_photo?.[0]);
        const deliveryTime = body.minimum_delivery_time && body.maximum_delivery_time
            ? `${body.minimum_delivery_time}-${body.maximum_delivery_time} ${body.delivery_time_type || 'min'}`
            : String(body.delivery_time || '30-40 min');
        const vendor = await this.prisma.vendors.create({
            data: {
                f_name: String(body.f_name).trim(),
                l_name: String(body.l_name || '').trim(),
                phone: String(body.phone).trim(),
                email: String(body.email).trim(),
                password: await bcrypt.hash(String(body.password), 10),
                status: 0,
                created_at: now,
                updated_at: now,
            },
        });
        const store = await this.prisma.stores.create({
            data: {
                name: String(body.name).trim(),
                phone: String(body.phone).trim(),
                email: String(body.email).trim(),
                address: String(body.address || ''),
                latitude: String(body.latitude || '0'),
                longitude: String(body.longitude || '0'),
                logo: logoFile,
                cover_photo: coverFile,
                delivery_time: deliveryTime,
                tax: Number(body.tax || 0),
                vendor_id: vendor.id,
                zone_id: body.zone_id ? BigInt(body.zone_id) : BigInt(1),
                module_id: body.module_id ? BigInt(body.module_id) : BigInt(1),
                status: 0,
                active: 0,
                store_business_model: body.business_plan || 'commission',
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'Store registration submitted successfully', store_id: Number(store.id), vendor_id: Number(vendor.id) };
    }
    async registerDeliveryMan(body, files) {
        if (!body?.f_name || !body?.phone || !body?.password || !body?.email) {
            throw new common_1.BadRequestException({ errors: [{ code: 'validation', message: 'f_name, email, phone, and password are required.' }] });
        }
        const phone = String(body.phone).trim();
        const email = String(body.email).trim();
        const exists = await this.prisma.delivery_men.findFirst({
            where: { OR: [{ phone }, { email }] },
        });
        if (exists) {
            throw new common_1.BadRequestException({ errors: [{ code: 'exists', message: 'Deliveryman with this phone or email already exists.' }] });
        }
        const now = new Date();
        const profileImg = savePublicStorageFile('delivery-man', files?.image?.[0]);
        const idImgs = (files?.identity_image || [])
            .map((f) => savePublicStorageFile('delivery-man', f))
            .filter((n) => Boolean(n));
        const dm = await this.prisma.delivery_men.create({
            data: {
                f_name: String(body.f_name).trim(),
                l_name: String(body.l_name || '').trim(),
                email,
                phone,
                password: await bcrypt.hash(String(body.password), 10),
                identity_type: String(body.identity_type || 'aadhar'),
                identity_number: String(body.identity_number || ''),
                identity_image: JSON.stringify(idImgs),
                image: profileImg,
                zone_id: body.zone_id ? BigInt(body.zone_id) : null,
                vehicle_id: body.vehicle_id ? BigInt(body.vehicle_id) : null,
                earning: body.earning !== undefined ? Number(body.earning) : 1,
                type: 'zone_wise',
                status: 0,
                active: 0,
                application_status: 'pending',
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'Deliveryman registration submitted successfully', id: Number(dm.id) };
    }
    async packageView(moduleType) {
        const where = { status: 1 };
        if (moduleType)
            where.module_type = moduleType;
        const packages = await this.prisma.subscription_packages.findMany({ where, orderBy: { price: 'asc' } });
        return { packages };
    }
    async businessPlan(body) {
        if (!body?.store_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'store_id', message: 'store_id is required' }] });
        await this.prisma.stores.update({
            where: { id: BigInt(body.store_id) },
            data: {
                store_business_model: body.business_plan === 'subscription' ? 'subscription' : 'commission',
                package_id: body.package_id ? BigInt(body.package_id) : null,
                updated_at: new Date(),
            },
        });
        return { message: 'Business plan updated successfully', store_id: body.store_id, business_plan: body.business_plan || 'commission' };
    }
    async subscriptionPaymentApi(body) {
        return { redirect_link: '', message: 'Subscription payment initialized', package_id: body?.package_id ?? null };
    }
    async packageRenew(body) {
        if (!body?.store_id || !body?.package_id) {
            throw new common_1.BadRequestException({ errors: [{ code: 'validation', message: 'store_id and package_id are required' }] });
        }
        const pkg = await this.prisma.subscription_packages.findUnique({ where: { id: BigInt(body.package_id) } });
        if (!pkg)
            throw new common_1.NotFoundException({ errors: [{ code: 'package', message: 'Package not found' }] });
        const expiry = new Date(Date.now() + Number(pkg.validity || 30) * 86400_000);
        await this.prisma.store_subscriptions.create({
            data: {
                package_id: pkg.id,
                store_id: BigInt(body.store_id),
                expiry_date: expiry,
                max_order: pkg.max_order,
                max_product: pkg.max_product,
                pos: pkg.pos,
                mobile_app: pkg.mobile_app,
                chat: pkg.chat,
                review: pkg.review,
                self_delivery: pkg.self_delivery,
                status: 1,
                total_package_renewed: 1,
                validity: pkg.validity,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Package renewed successfully', expiry_date: expiry };
    }
    async cancelSubscription(body) {
        if (!body?.store_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'store_id', message: 'store_id is required' }] });
        await this.prisma.store_subscriptions.updateMany({
            where: { store_id: BigInt(body.store_id), status: 1 },
            data: { is_canceled: 1, status: 0, updated_at: new Date() },
        });
        return { message: 'Subscription canceled successfully' };
    }
    async checkProductLimits(storeId) {
        if (!storeId)
            return { disable_item_creation: false };
        const sub = await this.prisma.store_subscriptions.findFirst({
            where: { store_id: BigInt(storeId), status: 1 },
            orderBy: { id: 'desc' },
        });
        if (!sub || sub.max_product === 'unlimited')
            return { disable_item_creation: false };
        const count = await this.prisma.items.count({ where: { store_id: BigInt(storeId) } });
        return { disable_item_creation: count >= Number(sub.max_product || 0), current_items: count, max_product: sub.max_product };
    }
    async getNotifications(auth, qToken) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        return this.prisma.user_notifications.findMany({ where: { vendor_id: vendor.id }, orderBy: { id: 'desc' }, take: 100 });
    }
    async getProfile(auth, qToken) {
        const { vendor, store } = await this.helper.resolveVendor(auth, qToken);
        const [wallet, orderCount, schedules] = await Promise.all([
            this.prisma.store_wallets.findFirst({ where: { vendor_id: vendor.id } }),
            store ? this.prisma.orders.count({ where: { store_id: store.id } }) : 0,
            store ? this.prisma.store_schedule.findMany({ where: { store_id: store.id }, orderBy: { day: 'asc' } }) : [],
        ]);
        return {
            ...vendor,
            id: Number(vendor.id),
            order_count: orderCount,
            todays_order_count: 0,
            this_week_order_count: 0,
            this_month_order_count: 0,
            balance: Number(wallet?.total_earning || 0) - Number(wallet?.total_withdrawn || 0),
            total_earning: Number(wallet?.total_earning || 0),
            total_withdrawn: Number(wallet?.total_withdrawn || 0),
            pending_withdraw: Number(wallet?.pending_withdraw || 0),
            cash_in_hands: Number(wallet?.collected_cash || 0),
            stores: store ? [{ ...store, schedules }] : [],
        };
    }
    async activeStatus(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        const next = store.active === 1 ? 0 : 1;
        await this.prisma.stores.update({ where: { id: store.id }, data: { active: next, updated_at: new Date() } });
        return { message: 'Store active status updated', active: next };
    }
    async getEarningData(auth, qToken) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        const wallet = await this.prisma.store_wallets.findFirst({ where: { vendor_id: vendor.id } });
        return {
            total_earning: Number(wallet?.total_earning || 0),
            total_withdrawn: Number(wallet?.total_withdrawn || 0),
            pending_withdraw: Number(wallet?.pending_withdraw || 0),
            collected_cash: Number(wallet?.collected_cash || 0),
            balance: Number(wallet?.total_earning || 0) - Number(wallet?.total_withdrawn || 0),
        };
    }
    async updateProfile(auth, qToken, body) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        const data = { updated_at: new Date() };
        if (body?.f_name)
            data.f_name = String(body.f_name).trim();
        if (body?.l_name !== undefined)
            data.l_name = String(body.l_name).trim();
        if (body?.phone)
            data.phone = String(body.phone).trim();
        if (body?.password)
            data.password = await bcrypt.hash(String(body.password), 10);
        await this.prisma.vendors.update({ where: { id: vendor.id }, data });
        return { message: 'successfully updated!' };
    }
    async updateAnnouncement(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.stores.update({
            where: { id: store.id },
            data: {
                announcement: body?.announcement_status !== undefined ? Number(body.announcement_status) : store.announcement,
                announcement_message: body?.announcement_message ?? store.announcement_message,
                updated_at: new Date(),
            },
        });
        return { message: 'Announcement updated successfully' };
    }
    async updateFcmToken(auth, qToken, body) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        await this.prisma.vendors.update({ where: { id: vendor.id }, data: { firebase_token: body?.fcm_token || null, updated_at: new Date() } });
        return { message: 'successfully updated!' };
    }
    async removeAccount(auth, qToken) {
        const { vendor, store } = await this.helper.resolveVendor(auth, qToken);
        if (store) {
            const activeOrders = await this.prisma.orders.count({
                where: { store_id: store.id, order_status: { in: ['pending', 'accepted', 'confirmed', 'processing', 'handover', 'picked_up'] } },
            });
            if (activeOrders > 0) {
                throw new common_1.BadRequestException({ errors: [{ code: 'ongoing-order', message: 'Cannot remove account with ongoing orders.' }] });
            }
            await this.prisma.stores.update({ where: { id: store.id }, data: { status: 0, active: 0, updated_at: new Date() } });
        }
        await this.prisma.vendors.update({ where: { id: vendor.id }, data: { status: 0, auth_token: null, updated_at: new Date() } });
        return { message: 'Account removed successfully' };
    }
    async searchOrder(auth, qToken, search = '') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        const where = { store_id: store.id };
        if (/^\d+$/.test(search.trim()))
            where.id = BigInt(search.trim());
        return this.prisma.orders.findMany({ where, orderBy: { id: 'desc' }, take: 50 });
    }
    async searchItems(auth, qToken, name = '') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, items: [] };
        const items = await this.prisma.items.findMany({
            where: { store_id: store.id, ...(name ? { name: { contains: name, mode: 'insensitive' } } : {}) },
            orderBy: { id: 'desc' },
            take: 50,
        });
        return { total_size: items.length, items };
    }
    async currentOrders(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        return this.prisma.orders.findMany({
            where: { store_id: store.id, order_status: { in: ['pending', 'accepted', 'confirmed', 'processing', 'handover', 'picked_up'] } },
            orderBy: { id: 'desc' },
        });
    }
    async completedOrders(auth, qToken, limit = '25', offset = '1') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, limit: Number(limit), offset: Number(offset), orders: [] };
        const take = Math.max(1, Number(limit) || 25);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const where = { store_id: store.id, order_status: { in: ['delivered', 'refunded'] } };
        const [total, orders] = await Promise.all([
            this.prisma.orders.count({ where }),
            this.prisma.orders.findMany({ where, orderBy: { id: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, orders };
    }
    async canceledOrders(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        return this.prisma.orders.findMany({ where: { store_id: store.id, order_status: 'canceled' }, orderBy: { id: 'desc' }, take: 50 });
    }
    async allOrders(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        return this.prisma.orders.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take: 100 });
    }
    async updateOrderStatus(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.order_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
        await this.prisma.orders.updateMany({
            where: { id: BigInt(body.order_id), store_id: store.id },
            data: { order_status: body.status, ...(body.reason ? { cancellation_reason: body.reason } : {}), updated_at: new Date() },
        });
        return { message: 'Status updated' };
    }
    async editOrderAmount(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.order_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
        await this.prisma.orders.updateMany({
            where: { id: BigInt(body.order_id), store_id: store.id },
            data: { order_amount: Number(body.order_amount || 0), updated_at: new Date() },
        });
        return { message: 'Order amount updated' };
    }
    async getOrderDetails(auth, qToken, orderId) {
        await this.helper.resolveVendor(auth, qToken);
        if (!orderId)
            throw new common_1.BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
        return this.prisma.order_details.findMany({ where: { order_id: BigInt(orderId) } });
    }
    async getOrder(auth, qToken, orderId) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !orderId)
            throw new common_1.BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
        const order = await this.prisma.orders.findFirst({ where: { id: BigInt(orderId), store_id: store.id } });
        if (!order)
            throw new common_1.NotFoundException({ errors: [{ code: 'order', message: 'Order not found' }] });
        const [customer, details] = await Promise.all([
            order.user_id ? this.prisma.users.findUnique({ where: { id: order.user_id }, select: { id: true, f_name: true, l_name: true, phone: true, email: true } }) : null,
            this.prisma.order_details.findMany({ where: { order_id: order.id } }),
        ]);
        return { ...order, customer, details };
    }
    async sendOrderOtp(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        const otp = String(Math.floor(1000 + Math.random() * 9000));
        if (store && body?.order_id) {
            await this.prisma.orders.updateMany({ where: { id: BigInt(body.order_id), store_id: store.id }, data: { otp, updated_at: new Date() } });
        }
        return { message: 'OTP sent successfully' };
    }
    async getBasicCampaigns(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        const campaigns = await this.prisma.campaigns.findMany({
            where: { status: 1, ...(store ? { module_id: store.module_id } : {}) },
            orderBy: { id: 'desc' },
        });
        const joined = store
            ? await this.prisma.$queryRaw `SELECT campaign_id, campaign_status FROM campaign_store WHERE store_id = ${store.id}`
            : [];
        const jMap = new Map(joined.map((j) => [String(j.campaign_id), j.campaign_status]));
        return campaigns.map((c) => ({ ...c, is_joined: jMap.has(String(c.id)), campaign_status: jMap.get(String(c.id)) || null }));
    }
    async joinCampaign(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.campaign_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'campaign_id', message: 'campaign_id is required' }] });
        const cid = BigInt(body.campaign_id);
        const existing = await this.prisma.$queryRaw `SELECT campaign_id FROM campaign_store WHERE campaign_id = ${cid} AND store_id = ${store.id} LIMIT 1`;
        if (!existing.length) {
            await this.prisma.$executeRaw `INSERT INTO campaign_store (campaign_id, store_id, campaign_status) VALUES (${cid}, ${store.id}, 'pending')`;
        }
        return { message: 'Successfully joined campaign' };
    }
    async leaveCampaign(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.campaign_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'campaign_id', message: 'campaign_id is required' }] });
        const cid = BigInt(body.campaign_id);
        await this.prisma.$executeRaw `DELETE FROM campaign_store WHERE campaign_id = ${cid} AND store_id = ${store.id}`;
        return { message: 'Successfully left campaign' };
    }
    async getItemsList(auth, qToken, limit = '25', offset = '1') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, limit: Number(limit), offset: Number(offset), items: [] };
        const take = Math.max(1, Number(limit) || 25);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const [total, items] = await Promise.all([
            this.prisma.items.count({ where: { store_id: store.id } }),
            this.prisma.items.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, items };
    }
    async withdrawList(auth, qToken) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        return this.prisma.withdraw_requests.findMany({ where: { vendor_id: vendor.id }, orderBy: { id: 'desc' } });
    }
    async updateBankInfo(auth, qToken, body) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        await this.prisma.vendors.update({
            where: { id: vendor.id },
            data: {
                bank_name: body?.bank_name ?? vendor.bank_name,
                branch: body?.branch ?? vendor.branch,
                holder_name: body?.holder_name ?? vendor.holder_name,
                account_no: body?.account_no ?? vendor.account_no,
                updated_at: new Date(),
            },
        });
        return { message: 'Bank info updated successfully' };
    }
    async requestWithdraw(auth, qToken, body) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        const amount = Number(body?.amount || 0);
        if (amount <= 0)
            throw new common_1.BadRequestException({ errors: [{ code: 'amount', message: 'Valid amount is required' }] });
        await this.prisma.withdraw_requests.create({
            data: {
                vendor_id: vendor.id,
                amount,
                withdrawal_method_id: body?.id ? BigInt(body.id) : null,
                approved: 0,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Withdraw request sent successfully' };
    }
    async makePayment(auth, qToken, body) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        return { redirect_link: '', message: 'Payment initiated', vendor_id: Number(vendor.id), amount: Number(body?.amount || 0) };
    }
    async makeWalletAdjustment(auth, qToken) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        const wallet = await this.prisma.store_wallets.findFirst({ where: { vendor_id: vendor.id } });
        if (!wallet)
            throw new common_1.NotFoundException({ errors: [{ code: 'wallet', message: 'Wallet not found' }] });
        const balance = Number(wallet.total_earning) - Number(wallet.total_withdrawn);
        const cash = Number(wallet.collected_cash);
        const adjust = Math.min(balance, cash);
        if (adjust <= 0)
            throw new common_1.BadRequestException({ errors: [{ code: 'balance', message: 'Insufficient balance for adjustment.' }] });
        await this.prisma.store_wallets.update({
            where: { id: wallet.id },
            data: { collected_cash: cash - adjust, total_withdrawn: Number(wallet.total_withdrawn) + adjust, updated_at: new Date() },
        });
        return { message: 'Wallet adjusted successfully', adjusted_amount: adjust };
    }
    async walletPaymentList(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { transactions: [] };
        const transactions = await this.prisma.account_transactions.findMany({
            where: { from_type: 'store', from_id: store.id },
            orderBy: { id: 'desc' },
            take: 100,
        });
        return { transactions };
    }
    async withdrawMethodList(auth, qToken) {
        await this.helper.resolveVendor(auth, qToken);
        return this.prisma.withdrawal_methods.findMany({ where: { is_active: 1 }, orderBy: { id: 'desc' } });
    }
    async vendorWithdrawMethods(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, methods: [] };
        const methods = await this.prisma.disbursement_withdrawal_methods.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
        return { total_size: methods.length, methods };
    }
    async vendorWithdrawMethodStore(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        const created = await this.prisma.disbursement_withdrawal_methods.create({
            data: {
                store_id: store.id,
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
    async vendorWithdrawMethodDefault(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.disbursement_withdrawal_methods.updateMany({ where: { store_id: store.id }, data: { is_default: 0 } });
        await this.prisma.disbursement_withdrawal_methods.updateMany({ where: { id: BigInt(body?.id || 0), store_id: store.id }, data: { is_default: 1, updated_at: new Date() } });
        return { message: 'Default method updated successfully' };
    }
    async vendorWithdrawMethodDelete(auth, qToken, qId, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.disbursement_withdrawal_methods.deleteMany({ where: { id: BigInt(qId || body?.id || 0), store_id: store.id } });
        return { message: 'Withdrawal method deleted successfully' };
    }
    async expenseReport(auth, qToken, limit = '10', offset = '1') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, limit: Number(limit), offset: Number(offset), expense: [] };
        const take = Math.max(1, Number(limit) || 10);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const [total, expense] = await Promise.all([
            this.prisma.expenses.count({ where: { store_id: store.id } }),
            this.prisma.expenses.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, expense };
    }
    async disbursementReport(auth, qToken, limit = '10', offset = '1') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, limit: Number(limit), offset: Number(offset), disbursements: [] };
        const take = Math.max(1, Number(limit) || 10);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const [total, disbursements] = await Promise.all([
            this.prisma.disbursement_details.count({ where: { store_id: store.id } }),
            this.prisma.disbursement_details.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, disbursements };
    }
    async subscriptionTransaction(auth, qToken, limit = '10', offset = '1') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, limit: Number(limit), offset: Number(offset), transactions: [] };
        const take = Math.max(1, Number(limit) || 10);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const [total, transactions] = await Promise.all([
            this.prisma.subscription_transactions.count({ where: { store_id: store.id } }),
            this.prisma.subscription_transactions.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, transactions };
    }
    async getUnits(auth, qToken) {
        await this.helper.resolveVendor(auth, qToken);
        return this.prisma.units.findMany({ orderBy: { id: 'asc' } });
    }
    async updateBusinessSetup(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        const data = { updated_at: new Date() };
        if (body?.name)
            data.name = String(body.name);
        if (body?.address !== undefined)
            data.address = String(body.address);
        if (body?.minimum_order !== undefined)
            data.minimum_order = Number(body.minimum_order);
        if (body?.delivery !== undefined)
            data.delivery = Boolean(Number(body.delivery));
        if (body?.take_away !== undefined)
            data.take_away = Boolean(Number(body.take_away));
        if (body?.schedule_order !== undefined)
            data.schedule_order = Boolean(Number(body.schedule_order));
        if (body?.gst_status !== undefined)
            data.gst = JSON.stringify({ status: Number(body.gst_status), code: body.gst || '' });
        await this.prisma.stores.update({ where: { id: store.id }, data });
        return { message: 'Business setup updated successfully' };
    }
    async addSchedule(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        const created = await this.prisma.store_schedule.create({
            data: {
                store_id: store.id,
                day: Number(body?.day ?? 0),
                opening_time: body?.opening_time ? new Date(`1970-01-01T${body.opening_time}Z`) : null,
                closing_time: body?.closing_time ? new Date(`1970-01-01T${body.closing_time}Z`) : null,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Schedule added successfully', id: Number(created.id) };
    }
    async removeSchedule(auth, qToken, id) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.store_schedule.deleteMany({ where: { id: BigInt(id || 0), store_id: store.id } });
        return { message: 'Schedule removed successfully' };
    }
    async getAttributes(auth, qToken) {
        await this.helper.resolveVendor(auth, qToken);
        return this.prisma.attributes.findMany({ orderBy: { name: 'asc' } });
    }
    async getCategories(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        return this.prisma.categories.findMany({
            where: { position: 0, status: 1, ...(store ? { module_id: store.module_id } : {}) },
            orderBy: { priority: 'desc' },
        });
    }
    async getCategoryChildes(auth, qToken, catId) {
        await this.helper.resolveVendor(auth, qToken);
        return this.prisma.categories.findMany({
            where: { parent_id: Number(catId || 0), status: 1 },
            orderBy: { priority: 'desc' },
        });
    }
    async getOrCreateVendorUserInfo(vendor) {
        let info = await this.prisma.user_infos.findFirst({ where: { vendor_id: vendor.id } });
        if (!info) {
            info = await this.prisma.user_infos.create({
                data: {
                    f_name: vendor.f_name,
                    l_name: vendor.l_name,
                    phone: vendor.phone,
                    email: vendor.email,
                    image: vendor.image,
                    vendor_id: vendor.id,
                    created_at: new Date(),
                    updated_at: new Date(),
                },
            });
        }
        return info;
    }
    async conversations(auth, qToken, limit = '10', offset = '1') {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        const info = await this.getOrCreateVendorUserInfo(vendor);
        const take = Math.max(1, Number(limit) || 10);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const where = { OR: [{ sender_id: info.id }, { receiver_id: info.id }] };
        const [total, conversations] = await Promise.all([
            this.prisma.conversations.count({ where }),
            this.prisma.conversations.findMany({ where, orderBy: { last_message_time: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, conversations };
    }
    async searchConversations(auth, qToken, name = '') {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        const info = await this.getOrCreateVendorUserInfo(vendor);
        const conversations = await this.prisma.conversations.findMany({
            where: { OR: [{ sender_id: info.id }, { receiver_id: info.id }] },
            orderBy: { last_message_time: 'desc' },
            take: 50,
        });
        return { conversations, query: name };
    }
    async messages(auth, qToken, convId, limit = '20', offset = '1') {
        await this.helper.resolveVendor(auth, qToken);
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
    async messagesStore(auth, qToken, body) {
        const { vendor } = await this.helper.resolveVendor(auth, qToken);
        const info = await this.getOrCreateVendorUserInfo(vendor);
        let convId = body?.conversation_id ? BigInt(body.conversation_id) : null;
        if (!convId) {
            const conv = await this.prisma.conversations.create({
                data: {
                    sender_id: info.id,
                    sender_type: 'vendor',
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
exports.VendorCoreV1Controller = VendorCoreV1Controller;
__decorate([
    (0, common_1.Post)('auth/vendor/sent_otp_on_phone_number'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "sendOtpOnPhoneNumber", null);
__decorate([
    (0, common_1.Post)('auth/vendor/forgot-password'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "forgotPassword", null);
__decorate([
    (0, common_1.Post)('auth/vendor/verify-token'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "verifyToken", null);
__decorate([
    (0, common_1.Put)('auth/vendor/reset-password'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "resetPassword", null);
__decorate([
    (0, common_1.Post)('auth/vendor/register'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileFieldsInterceptor)([
        { name: 'logo', maxCount: 1 },
        { name: 'cover_photo', maxCount: 1 },
    ], { storage: (0, multer_1.memoryStorage)(), limits: { fileSize: 10 * 1024 * 1024 } })),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.UploadedFiles)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "registerVendor", null);
__decorate([
    (0, common_1.Post)('auth/delivery-man/store'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileFieldsInterceptor)([
        { name: 'image', maxCount: 1 },
        { name: 'identity_image', maxCount: 5 },
    ], { storage: (0, multer_1.memoryStorage)(), limits: { fileSize: 10 * 1024 * 1024 } })),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.UploadedFiles)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "registerDeliveryMan", null);
__decorate([
    (0, common_1.Get)('vendor/package-view'),
    __param(0, (0, common_1.Query)('module_type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "packageView", null);
__decorate([
    (0, common_1.Post)('vendor/business_plan'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "businessPlan", null);
__decorate([
    (0, common_1.Post)('vendor/subscription/payment/api'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "subscriptionPaymentApi", null);
__decorate([
    (0, common_1.Post)('vendor/package-renew'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "packageRenew", null);
__decorate([
    (0, common_1.Post)('vendor/cancel-subscription'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "cancelSubscription", null);
__decorate([
    (0, common_1.Get)('vendor/check-product-limits'),
    __param(0, (0, common_1.Query)('store_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "checkProductLimits", null);
__decorate([
    (0, common_1.Get)('vendor/notifications'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getNotifications", null);
__decorate([
    (0, common_1.Get)('vendor/profile'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getProfile", null);
__decorate([
    (0, common_1.Post)('vendor/update-active-status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "activeStatus", null);
__decorate([
    (0, common_1.Get)('vendor/earning-info'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getEarningData", null);
__decorate([
    (0, common_1.Put)('vendor/update-profile'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "updateProfile", null);
__decorate([
    (0, common_1.Put)('vendor/update-announcment'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "updateAnnouncement", null);
__decorate([
    (0, common_1.Put)('vendor/update-fcm-token'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "updateFcmToken", null);
__decorate([
    (0, common_1.Delete)('vendor/remove-account'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "removeAccount", null);
__decorate([
    (0, common_1.Get)('vendor/search-order'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "searchOrder", null);
__decorate([
    (0, common_1.Get)('vendor/search-items'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('name')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "searchItems", null);
__decorate([
    (0, common_1.Get)('vendor/current-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "currentOrders", null);
__decorate([
    (0, common_1.Get)('vendor/completed-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "completedOrders", null);
__decorate([
    (0, common_1.Get)('vendor/canceled-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "canceledOrders", null);
__decorate([
    (0, common_1.Get)('vendor/all-orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "allOrders", null);
__decorate([
    (0, common_1.Put)('vendor/update-order-status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "updateOrderStatus", null);
__decorate([
    (0, common_1.Put)('vendor/update-order-amount'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "editOrderAmount", null);
__decorate([
    (0, common_1.Get)('vendor/order-details'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('order_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getOrderDetails", null);
__decorate([
    (0, common_1.Get)('vendor/order'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('order_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getOrder", null);
__decorate([
    (0, common_1.Put)('vendor/send-order-otp'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "sendOrderOtp", null);
__decorate([
    (0, common_1.Get)('vendor/get-basic-campaigns'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getBasicCampaigns", null);
__decorate([
    (0, common_1.Put)('vendor/campaign-join'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "joinCampaign", null);
__decorate([
    (0, common_1.Put)('vendor/campaign-leave'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "leaveCampaign", null);
__decorate([
    (0, common_1.Get)('vendor/get-items-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getItemsList", null);
__decorate([
    (0, common_1.Get)('vendor/get-withdraw-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "withdrawList", null);
__decorate([
    (0, common_1.Put)('vendor/update-bank-info'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "updateBankInfo", null);
__decorate([
    (0, common_1.Post)('vendor/request-withdraw'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "requestWithdraw", null);
__decorate([
    (0, common_1.Post)('vendor/make-collected-cash-payment'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "makePayment", null);
__decorate([
    (0, common_1.Post)('vendor/make-wallet-adjustment'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "makeWalletAdjustment", null);
__decorate([
    (0, common_1.Get)('vendor/wallet-payment-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "walletPaymentList", null);
__decorate([
    (0, common_1.Get)('vendor/get-withdraw-method-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "withdrawMethodList", null);
__decorate([
    (0, common_1.Get)('vendor/withdraw-method/list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "vendorWithdrawMethods", null);
__decorate([
    (0, common_1.Post)('vendor/withdraw-method/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "vendorWithdrawMethodStore", null);
__decorate([
    (0, common_1.Post)('vendor/withdraw-method/make-default'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "vendorWithdrawMethodDefault", null);
__decorate([
    (0, common_1.Delete)('vendor/withdraw-method/delete'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "vendorWithdrawMethodDelete", null);
__decorate([
    (0, common_1.Get)('vendor/get-expense'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "expenseReport", null);
__decorate([
    (0, common_1.Get)('vendor/get-disbursement-report'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "disbursementReport", null);
__decorate([
    (0, common_1.Get)('vendor/subscription-transaction'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "subscriptionTransaction", null);
__decorate([
    (0, common_1.Get)('vendor/unit'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getUnits", null);
__decorate([
    (0, common_1.Put)('vendor/update-business-setup'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "updateBusinessSetup", null);
__decorate([
    (0, common_1.Post)('vendor/schedule/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "addSchedule", null);
__decorate([
    (0, common_1.Delete)('vendor/schedule/:store_schedule'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Param)('store_schedule')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "removeSchedule", null);
__decorate([
    (0, common_1.Get)('vendor/attributes'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getAttributes", null);
__decorate([
    (0, common_1.Get)('vendor/categories'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getCategories", null);
__decorate([
    (0, common_1.Get)('vendor/categories/childes/:category_id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Param)('category_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "getCategoryChildes", null);
__decorate([
    (0, common_1.Get)('vendor/message/list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "conversations", null);
__decorate([
    (0, common_1.Get)('vendor/message/search-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('name')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "searchConversations", null);
__decorate([
    (0, common_1.Get)('vendor/message/details'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('conversation_id')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "messages", null);
__decorate([
    (0, common_1.Post)('vendor/message/send'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCoreV1Controller.prototype, "messagesStore", null);
exports.VendorCoreV1Controller = VendorCoreV1Controller = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        vendor_v1_helper_1.VendorV1Helper])
], VendorCoreV1Controller);
//# sourceMappingURL=vendor-core-v1.controller.js.map