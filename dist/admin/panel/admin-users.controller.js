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
exports.AdminUsersController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const multer_1 = require("multer");
const path_1 = require("path");
const fs = __importStar(require("fs"));
const bcrypt = __importStar(require("bcryptjs"));
const crypto_1 = require("crypto");
const auth_guard_1 = require("../../auth/auth.guard");
const prisma_service_1 = require("../../prisma/prisma.service");
const makeStorage = (folder) => (0, multer_1.diskStorage)({
    destination: (_req, _file, cb) => {
        const dir = `./uploads/${folder}`;
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (_req, file, cb) => {
        const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${(0, path_1.extname)(file.originalname || '.png')}`;
        cb(null, name);
    },
});
let AdminUsersController = class AdminUsersController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getConfiguredLanguages() {
        const setting = await this.prisma.business_settings.findFirst({ where: { key: 'language' } });
        if (!setting?.value)
            return ['en'];
        try {
            const parsed = JSON.parse(setting.value);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.map((v) => String(v)).filter(Boolean);
            }
        }
        catch {
        }
        return ['en'];
    }
    normalizeCashbackCustomerIds(input) {
        let arr = [];
        if (Array.isArray(input)) {
            arr = input.map((v) => String(v).trim()).filter(Boolean);
        }
        else if (typeof input === 'string' && input.trim()) {
            try {
                const parsed = JSON.parse(input);
                arr = Array.isArray(parsed) ? parsed.map((v) => String(v).trim()).filter(Boolean) : [input.trim()];
            }
            catch {
                arr = [input.trim()];
            }
        }
        if (arr.length === 0 || arr.includes('all'))
            return ['all'];
        return Array.from(new Set(arr));
    }
    parseCashbackCustomerIds(raw) {
        if (!raw)
            return ['all'];
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.map((v) => String(v));
            }
        }
        catch {
        }
        return ['all'];
    }
    validateCashbackPayload(b) {
        const title = String(b.title ?? '').trim();
        if (!title)
            throw new common_1.BadRequestException('Title is required');
        if (title.length > 191)
            throw new common_1.BadRequestException('Title may not be greater than 191 characters');
        if (!b.start_date)
            throw new common_1.BadRequestException('Start date is required');
        if (!b.end_date)
            throw new common_1.BadRequestException('End date is required');
        const startDate = new Date(b.start_date);
        const endDate = new Date(b.end_date);
        if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
            throw new common_1.BadRequestException('Invalid start or end date');
        }
        if (endDate < startDate) {
            throw new common_1.BadRequestException('End date must be on or after start date');
        }
        const cashbackType = String(b.cashback_type || 'percentage');
        if (!['percentage', 'amount'].includes(cashbackType)) {
            throw new common_1.BadRequestException('Cashback type must be percentage or amount');
        }
        const cashbackAmount = Number(b.cashback_amount);
        if (b.cashback_amount === undefined || b.cashback_amount === '' || Number.isNaN(cashbackAmount) || cashbackAmount < 1) {
            throw new common_1.BadRequestException('Cashback amount must be at least 1');
        }
        const minPurchase = Number(b.min_purchase ?? 0);
        if (Number.isNaN(minPurchase) || minPurchase < 0) {
            throw new common_1.BadRequestException('Minimum purchase must be 0 or greater');
        }
        const sameUserLimit = Number(b.same_user_limit ?? 0);
        if (Number.isNaN(sameUserLimit) || sameUserLimit < 0) {
            throw new common_1.BadRequestException('Limit for same user must be 0 or greater');
        }
        let maxDiscount = Number(b.max_discount ?? 0);
        if (cashbackType === 'percentage') {
            if (cashbackAmount > 100) {
                throw new common_1.BadRequestException('Cashback percentage cannot exceed 100');
            }
            if (b.max_discount === undefined || b.max_discount === null || b.max_discount === '' || Number.isNaN(maxDiscount) || maxDiscount < 0) {
                throw new common_1.BadRequestException('Maximum discount is required for percentage cashback');
            }
        }
        else {
            if (cashbackAmount >= minPurchase) {
                throw new common_1.BadRequestException('The cashback amount should not be greater or equal than the minimum purchase value.');
            }
            if (Number.isNaN(maxDiscount) || maxDiscount < 0) {
                maxDiscount = 0;
            }
        }
        const customerIds = this.normalizeCashbackCustomerIds(b.customer_id);
        return {
            title,
            customerIds,
            cashbackType,
            cashbackAmount,
            minPurchase,
            maxDiscount,
            startDate,
            endDate,
            sameUserLimit: Math.floor(sameUserLimit),
        };
    }
    async syncCashbackTranslations(cashbackId, translations) {
        if (!translations || typeof translations !== 'object')
            return;
        for (const [locale, rawVal] of Object.entries(translations)) {
            if (!locale || locale === 'default')
                continue;
            const value = String(rawVal ?? '').trim();
            const existing = await this.prisma.translations.findFirst({
                where: {
                    translationable_type: 'App\\Models\\CashBack',
                    translationable_id: cashbackId,
                    locale,
                    key: 'title',
                },
            });
            if (value) {
                if (existing) {
                    await this.prisma.translations.update({
                        where: { id: existing.id },
                        data: { value },
                    });
                }
                else {
                    await this.prisma.translations.create({
                        data: {
                            translationable_type: 'App\\Models\\CashBack',
                            translationable_id: cashbackId,
                            locale,
                            key: 'title',
                            value,
                        },
                    });
                }
            }
            else if (existing) {
                await this.prisma.translations.delete({ where: { id: existing.id } });
            }
        }
    }
    async cashbackList(search, page, limit) {
        const where = {};
        if (search && search.trim()) {
            const words = search.trim().split(/\s+/);
            where.AND = words.map((w) => ({ title: { contains: w, mode: 'insensitive' } }));
        }
        const pageNum = Math.max(1, Number(page || 1));
        const take = Math.min(100, Math.max(1, Number(limit || 25)));
        const skip = (pageNum - 1) * take;
        const [total, rows, languages] = await Promise.all([
            this.prisma.cash_backs.count({ where }),
            this.prisma.cash_backs.findMany({ where, orderBy: { id: 'desc' }, skip, take }),
            this.getConfiguredLanguages(),
        ]);
        const data = rows.map((r) => ({
            ...r,
            customer_ids: this.parseCashbackCustomerIds(r.customer_id),
        }));
        return { total, page: pageNum, limit: take, languages, data };
    }
    async cashbackCustomers() {
        const users = await this.prisma.users.findMany({
            select: { id: true, f_name: true, l_name: true, phone: true },
            orderBy: { id: 'desc' },
        });
        return { data: users };
    }
    async cashbackDetail(id) {
        const cashbackId = BigInt(id);
        const [row, trRows, languages] = await Promise.all([
            this.prisma.cash_backs.findUnique({ where: { id: cashbackId } }),
            this.prisma.translations.findMany({
                where: {
                    translationable_type: 'App\\Models\\CashBack',
                    translationable_id: cashbackId,
                    key: 'title',
                },
            }),
            this.getConfiguredLanguages(),
        ]);
        if (!row)
            throw new common_1.NotFoundException('Cashback not found');
        const translations = {};
        for (const t of trRows) {
            translations[t.locale] = t.value || '';
        }
        return {
            languages,
            data: {
                ...row,
                customer_ids: this.parseCashbackCustomerIds(row.customer_id),
                translations,
            },
        };
    }
    async createCashback(b) {
        const v = this.validateCashbackPayload(b);
        const created = await this.prisma.cash_backs.create({
            data: {
                title: v.title,
                customer_id: JSON.stringify(v.customerIds),
                cashback_type: v.cashbackType,
                cashback_amount: v.cashbackAmount,
                min_purchase: v.minPurchase,
                max_discount: v.maxDiscount,
                start_date: v.startDate,
                end_date: v.endDate,
                same_user_limit: v.sameUserLimit,
                total_used: 0,
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        await this.syncCashbackTranslations(created.id, b.translations);
        return { message: 'Cashback added successfully', data: created };
    }
    async updateCashback(id, b) {
        const cashbackId = BigInt(id);
        const existing = await this.prisma.cash_backs.findUnique({ where: { id: cashbackId } });
        if (!existing)
            throw new common_1.NotFoundException('Cashback not found');
        const v = this.validateCashbackPayload(b);
        const updated = await this.prisma.cash_backs.update({
            where: { id: cashbackId },
            data: {
                title: v.title,
                customer_id: JSON.stringify(v.customerIds),
                cashback_type: v.cashbackType,
                cashback_amount: v.cashbackAmount,
                min_purchase: v.minPurchase,
                max_discount: v.maxDiscount,
                start_date: v.startDate,
                end_date: v.endDate,
                same_user_limit: v.sameUserLimit,
                updated_at: new Date(),
            },
        });
        await this.syncCashbackTranslations(cashbackId, b.translations);
        return { message: 'Cashback updated successfully', data: updated };
    }
    async toggleCashback(id, status) {
        const next = Number(status) ? 1 : 0;
        const updated = await this.prisma.cash_backs.update({
            where: { id: BigInt(id) },
            data: { status: next, updated_at: new Date() },
        });
        return {
            message: next ? 'Cashback Successfully Enabled' : 'Cashback Disabled',
            data: updated,
        };
    }
    async deleteCashback(id) {
        const cashbackId = BigInt(id);
        await this.prisma.translations.deleteMany({
            where: {
                translationable_type: 'App\\Models\\CashBack',
                translationable_id: cashbackId,
            },
        });
        await this.prisma.cash_backs.delete({ where: { id: cashbackId } });
        return { message: 'Cashback deleted successfully' };
    }
    async vehiclesList(search) {
        const where = {};
        if (search)
            where.type = { contains: search, mode: 'insensitive' };
        const [vehicles, dms] = await Promise.all([
            this.prisma.d_m_vehicles.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.delivery_men.findMany({ select: { vehicle_id: true } }),
        ]);
        const countMap = new Map();
        for (const d of dms) {
            if (d.vehicle_id) {
                const k = String(d.vehicle_id);
                countMap.set(k, (countMap.get(k) || 0) + 1);
            }
        }
        const data = vehicles.map((v) => ({
            ...v,
            total_deliveryman: countMap.get(String(v.id)) || 0,
        }));
        return { total: data.length, data };
    }
    async createVehicle(b) {
        if (!b.type)
            throw new common_1.BadRequestException('Vehicle type is required');
        const created = await this.prisma.d_m_vehicles.create({
            data: {
                type: String(b.type).trim(),
                starting_coverage_area: Number(b.starting_coverage_area || 0),
                maximum_coverage_area: Number(b.maximum_coverage_area || 0),
                extra_charges: Number(b.extra_charges || 0),
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Vehicle category created', data: created };
    }
    async updateVehicle(id, b) {
        const updated = await this.prisma.d_m_vehicles.update({
            where: { id: BigInt(id) },
            data: {
                ...(b.type !== undefined ? { type: String(b.type).trim() } : {}),
                ...(b.starting_coverage_area !== undefined ? { starting_coverage_area: Number(b.starting_coverage_area) } : {}),
                ...(b.maximum_coverage_area !== undefined ? { maximum_coverage_area: Number(b.maximum_coverage_area) } : {}),
                ...(b.extra_charges !== undefined ? { extra_charges: Number(b.extra_charges) } : {}),
                updated_at: new Date(),
            },
        });
        return { message: 'Vehicle category updated', data: updated };
    }
    async toggleVehicle(id, status) {
        const updated = await this.prisma.d_m_vehicles.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Status updated', data: updated };
    }
    async deleteVehicle(id) {
        await this.prisma.d_m_vehicles.delete({ where: { id: BigInt(id) } });
        return { message: 'Vehicle deleted' };
    }
    parseJsonStringArray(raw) {
        if (!raw)
            return [];
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                return parsed.map((v) => (typeof v === 'string' ? v : v?.img || '')).filter(Boolean);
            }
        }
        catch {
        }
        return [];
    }
    async newDeliveryMen(tab = 'pending', zoneId, search, page, limit) {
        const where = { application_status: tab === 'denied' ? 'denied' : 'pending' };
        if (zoneId && zoneId !== 'all')
            where.zone_id = BigInt(zoneId);
        if (search && search.trim()) {
            const q = search.trim();
            where.OR = [
                { f_name: { contains: q, mode: 'insensitive' } },
                { l_name: { contains: q, mode: 'insensitive' } },
                { phone: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
            ];
        }
        const pageNum = Math.max(1, Number(page || 1));
        const take = Math.min(100, Math.max(1, Number(limit || 25)));
        const skip = (pageNum - 1) * take;
        const [total, rows, zones] = await Promise.all([
            this.prisma.delivery_men.count({ where }),
            this.prisma.delivery_men.findMany({ where, orderBy: { id: 'desc' }, skip, take }),
            this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        const zMap = new Map(zones.map((z) => [String(z.id), z.name]));
        const data = rows.map((d) => ({
            ...d,
            zone_name: d.zone_id ? zMap.get(String(d.zone_id)) || 'Zone deleted' : 'Zone deleted',
            job_type: d.earning === 1 ? 'Freelancer' : 'Salary based',
            identity_images: this.parseJsonStringArray(d.identity_image),
        }));
        return { total, page: pageNum, limit: take, zones, data };
    }
    async updateDmApplication(id, status) {
        const nextStatus = status === 'approved' ? 'approved' : 'denied';
        const updated = await this.prisma.delivery_men.update({
            where: { id: BigInt(id) },
            data: {
                application_status: nextStatus,
                status: nextStatus === 'approved' ? 1 : 0,
                updated_at: new Date(),
            },
        });
        return {
            message: nextStatus === 'approved' ? 'Deliveryman application approved' : 'Deliveryman application denied',
            data: updated,
        };
    }
    async updateDmStatus(id, status) {
        const next = Number(status) ? 1 : 0;
        const updated = await this.prisma.delivery_men.update({
            where: { id: BigInt(id) },
            data: { status: next, updated_at: new Date() },
        });
        return {
            message: next ? 'Deliveryman unsuspended successfully' : 'Deliveryman suspended successfully',
            data: updated,
        };
    }
    async updateDmEarning(id, earning) {
        const next = Number(earning) ? 1 : 0;
        const updated = await this.prisma.delivery_men.update({
            where: { id: BigInt(id) },
            data: { earning: next, updated_at: new Date() },
        });
        return {
            message: next ? 'Deliveryman type changed to Freelancer' : 'Deliveryman type changed to Salary based',
            data: updated,
        };
    }
    async editDeliveryManDetail(id) {
        const dmId = BigInt(id);
        const [dm, zones, vehicles] = await Promise.all([
            this.prisma.delivery_men.findUnique({ where: { id: dmId } }),
            this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
            this.prisma.d_m_vehicles.findMany({ where: { status: 1 }, select: { id: true, type: true }, orderBy: { type: 'asc' } }),
        ]);
        if (!dm)
            throw new common_1.NotFoundException('Deliveryman not found');
        return {
            data: {
                ...dm,
                identity_images: this.parseJsonStringArray(dm.identity_image),
            },
            zones,
            vehicles,
        };
    }
    async previewDeliveryMan(id, tab = 'info', page, limit, date, search, conversationWith = 'customer', conversationId) {
        const dmId = BigInt(id);
        const dm = await this.prisma.delivery_men.findUnique({ where: { id: dmId } });
        if (!dm)
            throw new common_1.NotFoundException('Deliveryman not found');
        const pageNum = Math.max(1, Number(page || 1));
        const take = Math.min(100, Math.max(1, Number(limit || 25)));
        const skip = (pageNum - 1) * take;
        const [zone, vehicle, wallet, allReviews, txCount] = await Promise.all([
            dm.zone_id ? this.prisma.zones.findUnique({ where: { id: dm.zone_id }, select: { id: true, name: true } }) : null,
            dm.vehicle_id ? this.prisma.d_m_vehicles.findUnique({ where: { id: dm.vehicle_id }, select: { id: true, type: true } }) : null,
            this.prisma.delivery_man_wallets.findFirst({ where: { delivery_man_id: dmId } }),
            this.prisma.d_m_reviews.findMany({ where: { delivery_man_id: dmId }, select: { rating: true } }),
            this.prisma.order_transactions.count({ where: { delivery_man_id: dmId } }),
        ]);
        const ratingBreakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
        let ratingSum = 0;
        for (const r of allReviews) {
            const rv = Math.min(5, Math.max(1, Number(r.rating || 0)));
            if (ratingBreakdown[rv] !== undefined)
                ratingBreakdown[rv] += 1;
            ratingSum += Number(r.rating || 0);
        }
        const totalReviews = allReviews.length;
        const avgRating = totalReviews > 0 ? Number((ratingSum / totalReviews).toFixed(1)) : 0;
        const collectedCash = Number(wallet?.collected_cash || 0);
        const totalEarning = Number(wallet?.total_earning || 0);
        const totalWithdrawn = Number(wallet?.total_withdrawn || 0);
        const pendingWithdraw = Number(wallet?.pending_withdraw || 0);
        const balance = totalEarning - (totalWithdrawn + pendingWithdraw + collectedCash);
        const baseProfile = {
            ...dm,
            zone_name: zone?.name || 'Zone deleted',
            vehicle_type: vehicle?.type || 'N/A',
            identity_images: this.parseJsonStringArray(dm.identity_image),
            avg_rating: avgRating,
            total_reviews: totalReviews,
            rating_breakdown: ratingBreakdown,
            stats: {
                total_delivered_orders: txCount,
                collected_cash: collectedCash,
                total_earning: totalEarning,
                balance,
                total_withdrawn: totalWithdrawn,
                pending_withdraw: pendingWithdraw,
            },
        };
        if (tab === 'transaction') {
            const txWhere = { delivery_man_id: dmId };
            if (date) {
                const start = new Date(`${date}T00:00:00.000Z`);
                const end = new Date(`${date}T23:59:59.999Z`);
                if (!Number.isNaN(start.getTime())) {
                    txWhere.created_at = { gte: start, lte: end };
                }
            }
            const [txTotal, txRows] = await Promise.all([
                this.prisma.order_transactions.count({ where: txWhere }),
                this.prisma.order_transactions.findMany({ where: txWhere, orderBy: { id: 'desc' }, skip, take }),
            ]);
            return {
                data: baseProfile,
                tab,
                total: txTotal,
                page: pageNum,
                limit: take,
                transactions: txRows.map((t) => ({
                    id: t.id,
                    order_id: t.order_id,
                    original_delivery_charge: Number(t.original_delivery_charge || 0),
                    dm_tips: Number(t.dm_tips || 0),
                    created_at: t.created_at,
                })),
            };
        }
        if (tab === 'order_list') {
            const [allOrdersAgg, orderTotal, orderRows] = await Promise.all([
                this.prisma.orders.findMany({
                    where: { delivery_man_id: dmId },
                    select: { order_amount: true, order_status: true },
                }),
                this.prisma.orders.count({ where: { delivery_man_id: dmId } }),
                this.prisma.orders.findMany({
                    where: { delivery_man_id: dmId },
                    orderBy: { id: 'desc' },
                    skip,
                    take,
                    select: {
                        id: true,
                        user_id: true,
                        is_guest: true,
                        delivery_address: true,
                        order_amount: true,
                        order_status: true,
                        order_type: true,
                        created_at: true,
                    },
                }),
            ]);
            const ongoingStatuses = ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'];
            let ongoingAmount = 0;
            let completedAmount = 0;
            let canceledCount = 0;
            for (const o of allOrdersAgg) {
                const amt = Number(o.order_amount || 0);
                if (ongoingStatuses.includes(o.order_status))
                    ongoingAmount += amt;
                if (o.order_status === 'delivered')
                    completedAmount += amt;
                if (o.order_status === 'canceled')
                    canceledCount += 1;
            }
            const userIds = Array.from(new Set(orderRows.map((o) => o.user_id).filter(Boolean)));
            const orderIds = orderRows.map((o) => o.id);
            const [users, detailsCounts] = await Promise.all([
                userIds.length
                    ? this.prisma.users.findMany({
                        where: { id: { in: userIds } },
                        select: { id: true, f_name: true, l_name: true, phone: true },
                    })
                    : [],
                orderIds.length
                    ? this.prisma.order_details.groupBy({
                        by: ['order_id'],
                        where: { order_id: { in: orderIds } },
                        _count: { id: true },
                    })
                    : [],
            ]);
            const uMap = new Map(users.map((u) => [String(u.id), u]));
            const dMap = new Map(detailsCounts.map((c) => [String(c.order_id), c._count.id]));
            const orders = orderRows.map((o) => {
                let customerName = '';
                let customerPhone = '';
                if (o.is_guest && o.delivery_address) {
                    try {
                        const addr = JSON.parse(o.delivery_address);
                        customerName = addr?.contact_person_name || 'Guest';
                        customerPhone = addr?.contact_person_number || '';
                    }
                    catch {
                        customerName = 'Guest';
                    }
                }
                else if (o.user_id && uMap.has(String(o.user_id))) {
                    const u = uMap.get(String(o.user_id));
                    customerName = `${u.f_name || ''} ${u.l_name || ''}`.trim();
                    customerPhone = u.phone || '';
                }
                return {
                    id: o.id,
                    user_id: o.user_id,
                    is_guest: o.is_guest,
                    customer_name: customerName || null,
                    customer_phone: customerPhone || '',
                    total_items: dMap.get(String(o.id)) || 0,
                    order_amount: Number(o.order_amount || 0),
                    order_status: o.order_status,
                    created_at: o.created_at,
                };
            });
            return {
                data: baseProfile,
                tab,
                total: orderTotal,
                page: pageNum,
                limit: take,
                order_stats: {
                    total_order: allOrdersAgg.length,
                    ongoing_order_amount: ongoingAmount,
                    completed_order_amount: completedAmount,
                    cancel_order_count: canceledCount,
                },
                orders,
            };
        }
        if (tab === 'conversation') {
            const dmUserInfo = await this.prisma.user_infos.findFirst({ where: { deliveryman_id: dmId } });
            if (!dmUserInfo) {
                return { data: baseProfile, tab, conversations: [], messages: [] };
            }
            const targetType = conversationWith === 'store' ? 'vendor' : 'customer';
            const convRows = await this.prisma.conversations.findMany({
                where: {
                    OR: [
                        { sender_id: dmUserInfo.id, receiver_type: targetType },
                        { receiver_id: dmUserInfo.id, sender_type: targetType },
                    ],
                },
                orderBy: { last_message_time: 'desc' },
                take: 50,
            });
            const otherIds = convRows.map((c) => (c.sender_id === dmUserInfo.id ? c.receiver_id : c.sender_id));
            const otherUsers = otherIds.length
                ? await this.prisma.user_infos.findMany({ where: { id: { in: otherIds } } })
                : [];
            const infoMap = new Map(otherUsers.map((u) => [String(u.id), u]));
            let conversations = convRows.map((c) => {
                const otherId = c.sender_id === dmUserInfo.id ? c.receiver_id : c.sender_id;
                const other = infoMap.get(String(otherId));
                return {
                    id: c.id,
                    other_id: otherId,
                    name: other ? `${other.f_name || ''} ${other.l_name || ''}`.trim() || other.phone || 'User' : 'User',
                    phone: other?.phone || '',
                    image: other?.image || null,
                    last_message_time: c.last_message_time,
                    unread_message_count: c.unread_message_count,
                };
            });
            if (search && search.trim()) {
                const q = search.trim().toLowerCase();
                conversations = conversations.filter((c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q));
            }
            let messages = [];
            if (conversationId) {
                const msgRows = await this.prisma.messages.findMany({
                    where: { conversation_id: BigInt(conversationId) },
                    orderBy: { id: 'asc' },
                    take: 200,
                });
                messages = msgRows.map((m) => ({
                    id: m.id,
                    sender_id: m.sender_id,
                    is_dm: m.sender_id === dmUserInfo.id,
                    message: m.message,
                    file: m.file,
                    created_at: m.created_at,
                }));
            }
            return { data: baseProfile, tab, conversations, messages };
        }
        if (tab === 'disbursement') {
            const disbWhere = { delivery_man_id: dmId };
            if (search && search.trim() && /^\d+$/.test(search.trim())) {
                disbWhere.disbursement_id = BigInt(search.trim());
            }
            const [disbTotal, disbRows] = await Promise.all([
                this.prisma.disbursement_details.count({ where: disbWhere }),
                this.prisma.disbursement_details.findMany({
                    where: disbWhere,
                    orderBy: { id: 'desc' },
                    skip,
                    take,
                }),
            ]);
            const methodIds = Array.from(new Set(disbRows.map((d) => d.payment_method).filter(Boolean)));
            const methods = methodIds.length
                ? await this.prisma.disbursement_withdrawal_methods.findMany({ where: { id: { in: methodIds } } })
                : [];
            const mMap = new Map(methods.map((m) => [String(m.id), m]));
            const disbursements = disbRows.map((d) => {
                const m = mMap.get(String(d.payment_method));
                let fields = {};
                if (m?.method_fields) {
                    try {
                        fields = JSON.parse(m.method_fields);
                    }
                    catch {
                        fields = {};
                    }
                }
                return {
                    id: d.id,
                    disbursement_id: d.disbursement_id,
                    disbursement_amount: Number(d.disbursement_amount || 0),
                    status: d.status,
                    method_name: m?.method_name || 'N/A',
                    method_fields: fields,
                    created_at: d.created_at,
                };
            });
            return { data: baseProfile, tab, total: disbTotal, page: pageNum, limit: take, disbursements };
        }
        const [reviewTotal, reviewRows] = await Promise.all([
            this.prisma.d_m_reviews.count({ where: { delivery_man_id: dmId } }),
            this.prisma.d_m_reviews.findMany({
                where: { delivery_man_id: dmId },
                orderBy: { id: 'desc' },
                skip,
                take,
            }),
        ]);
        const reviewerIds = Array.from(new Set(reviewRows.map((r) => r.user_id).filter(Boolean)));
        const reviewers = reviewerIds.length
            ? await this.prisma.users.findMany({
                where: { id: { in: reviewerIds } },
                select: { id: true, f_name: true, l_name: true },
            })
            : [];
        const revMap = new Map(reviewers.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        return {
            data: baseProfile,
            tab: 'info',
            total: reviewTotal,
            page: pageNum,
            limit: take,
            reviews: reviewRows.map((r) => ({
                ...r,
                customer_name: revMap.get(String(r.user_id)) || null,
            })),
        };
    }
    async updateDeliveryMan(id, b, files) {
        const dmId = BigInt(id);
        const existing = await this.prisma.delivery_men.findUnique({ where: { id: dmId } });
        if (!existing)
            throw new common_1.NotFoundException('Deliveryman not found');
        if (b.phone && String(b.phone).trim() !== existing.phone) {
            const dup = await this.prisma.delivery_men.findFirst({
                where: { phone: String(b.phone).trim(), NOT: { id: dmId } },
            });
            if (dup)
                throw new common_1.BadRequestException('Phone number already exists');
        }
        const data = {
            ...(b.f_name !== undefined ? { f_name: String(b.f_name).trim() } : {}),
            ...(b.l_name !== undefined ? { l_name: String(b.l_name).trim() } : {}),
            ...(b.email !== undefined ? { email: String(b.email).trim() || null } : {}),
            ...(b.phone !== undefined ? { phone: String(b.phone).trim() } : {}),
            ...(b.zone_id ? { zone_id: BigInt(b.zone_id) } : {}),
            ...(b.vehicle_id ? { vehicle_id: BigInt(b.vehicle_id) } : {}),
            ...(b.earning !== undefined ? { earning: Number(b.earning) } : {}),
            ...(b.identity_type !== undefined ? { identity_type: String(b.identity_type) } : {}),
            ...(b.identity_number !== undefined ? { identity_number: String(b.identity_number).trim() } : {}),
            ...(b.status !== undefined ? { status: Number(b.status) } : {}),
            updated_at: new Date(),
        };
        if (b.password && String(b.password).trim()) {
            if (String(b.password).length < 8) {
                throw new common_1.BadRequestException('Password must be at least 8 characters');
            }
            data.password = await bcrypt.hash(String(b.password), 10);
        }
        if (files?.image?.[0]?.filename) {
            data.image = files.image[0].filename;
        }
        if (files?.identity_image?.length) {
            data.identity_image = JSON.stringify(files.identity_image.map((f) => f.filename));
        }
        const updated = await this.prisma.delivery_men.update({ where: { id: dmId }, data });
        return { message: 'Deliveryman updated successfully', data: updated };
    }
    async viewCustomer(id, search, page, limit) {
        const uid = BigInt(id);
        const user = await this.prisma.users.findUnique({
            where: { id: uid },
            select: {
                id: true,
                f_name: true,
                l_name: true,
                phone: true,
                email: true,
                image: true,
                status: true,
                wallet_balance: true,
                loyalty_point: true,
                order_count: true,
                created_at: true,
            },
        });
        if (!user)
            throw new common_1.NotFoundException('Customer not found');
        const orderWhere = { user_id: uid };
        if (search && search.trim() && /^\d+$/.test(search.trim())) {
            orderWhere.id = BigInt(search.trim());
        }
        const pageNum = Math.max(1, Number(page || 1));
        const take = Math.min(100, Math.max(1, Number(limit || 25)));
        const skip = (pageNum - 1) * take;
        const [addresses, totalOrdersAll, totalSpentAgg, ordersTotal, orderRows] = await Promise.all([
            this.prisma.customer_addresses.findMany({
                where: { user_id: uid },
                orderBy: { id: 'desc' },
                select: { id: true, address: true, address_type: true, latitude: true, longitude: true, pincode: true },
            }),
            this.prisma.orders.count({ where: { user_id: uid } }),
            this.prisma.orders.aggregate({
                where: { user_id: uid },
                _sum: { order_amount: true },
            }),
            this.prisma.orders.count({ where: orderWhere }),
            this.prisma.orders.findMany({
                where: orderWhere,
                orderBy: { id: 'desc' },
                skip,
                take,
                select: {
                    id: true,
                    store_id: true,
                    module_id: true,
                    order_type: true,
                    order_amount: true,
                    order_status: true,
                    payment_status: true,
                    created_at: true,
                },
            }),
        ]);
        const storeIds = Array.from(new Set(orderRows.map((o) => o.store_id).filter(Boolean)));
        const orderIds = orderRows.map((o) => o.id);
        const [stores, detailsCounts] = await Promise.all([
            storeIds.length
                ? this.prisma.stores.findMany({ where: { id: { in: storeIds } }, select: { id: true, name: true } })
                : [],
            orderIds.length
                ? this.prisma.order_details.groupBy({
                    by: ['order_id'],
                    where: { order_id: { in: orderIds } },
                    _count: { id: true },
                })
                : [],
        ]);
        const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
        const dMap = new Map(detailsCounts.map((c) => [String(c.order_id), c._count.id]));
        return {
            total: ordersTotal,
            page: pageNum,
            limit: take,
            data: {
                ...user,
                wallet_balance: Number(user.wallet_balance || 0),
                loyalty_point: Number(user.loyalty_point || 0),
                total_orders: totalOrdersAll,
                total_spent: Number(totalSpentAgg._sum.order_amount || 0),
                addresses,
                orders: orderRows.map((o) => ({
                    ...o,
                    store_name: o.store_id ? sMap.get(String(o.store_id)) || 'Store deleted!' : null,
                    details_count: dMap.get(String(o.id)) || 0,
                    order_amount: Number(o.order_amount || 0),
                })),
            },
        };
    }
    async deliveryManList(filter, type, jobType, zoneId, search, page, limit) {
        const where = { application_status: 'approved', type: 'zone_wise' };
        const effectiveFilter = filter || type;
        if (effectiveFilter === 'active') {
            where.active = 1;
            where.status = 1;
        }
        else if (effectiveFilter === 'inactive') {
            where.active = 0;
            where.status = 1;
        }
        else if (effectiveFilter === 'blocked') {
            where.status = 0;
        }
        if (jobType === 'freelancer')
            where.earning = 1;
        if (jobType === 'salary_base')
            where.earning = 0;
        if (zoneId && zoneId !== 'all')
            where.zone_id = BigInt(zoneId);
        if (search && search.trim()) {
            const q = search.trim();
            where.OR = [
                { f_name: { contains: q, mode: 'insensitive' } },
                { l_name: { contains: q, mode: 'insensitive' } },
                { phone: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
            ];
        }
        const pageNum = Math.max(1, Number(page || 1));
        const take = Math.min(200, Math.max(1, Number(limit || 25)));
        const skip = (pageNum - 1) * take;
        const [total, rows, zones] = await Promise.all([
            this.prisma.delivery_men.count({ where }),
            this.prisma.delivery_men.findMany({ where, orderBy: { id: 'desc' }, skip, take }),
            this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        const dmIds = rows.map((r) => r.id);
        const [reviews, txCounts] = await Promise.all([
            dmIds.length
                ? this.prisma.d_m_reviews.findMany({
                    where: { delivery_man_id: { in: dmIds } },
                    select: { delivery_man_id: true, rating: true },
                })
                : [],
            dmIds.length
                ? this.prisma.order_transactions.groupBy({
                    by: ['delivery_man_id'],
                    where: { delivery_man_id: { in: dmIds } },
                    _count: { id: true },
                })
                : [],
        ]);
        const zMap = new Map(zones.map((z) => [String(z.id), z.name]));
        const rMap = new Map();
        for (const r of reviews) {
            const k = String(r.delivery_man_id);
            const cur = rMap.get(k) || { sum: 0, count: 0 };
            cur.sum += Number(r.rating || 0);
            cur.count += 1;
            rMap.set(k, cur);
        }
        const txMap = new Map(txCounts.map((c) => [String(c.delivery_man_id), c._count.id]));
        const data = rows.map((d) => {
            const rr = rMap.get(String(d.id));
            return {
                ...d,
                zone_name: d.zone_id ? zMap.get(String(d.zone_id)) || 'Zone deleted' : 'Zone deleted',
                avg_rating: rr && rr.count > 0 ? Number((rr.sum / rr.count).toFixed(1)) : 0,
                total_completed_orders: txMap.get(String(d.id)) ?? d.order_count ?? 0,
            };
        });
        return { total, page: pageNum, limit: take, zones, data };
    }
    async storeDeliveryMan(b, files) {
        if (!b.f_name || !b.phone || !b.password) {
            throw new common_1.BadRequestException('First name, phone and password are required');
        }
        if (String(b.password).length < 8) {
            throw new common_1.BadRequestException('Password must be at least 8 characters');
        }
        const phone = String(b.phone).trim();
        const existingPhone = await this.prisma.delivery_men.findFirst({ where: { phone } });
        if (existingPhone) {
            throw new common_1.BadRequestException('Phone number already registered for another deliveryman');
        }
        const hash = await bcrypt.hash(String(b.password), 10);
        const created = await this.prisma.delivery_men.create({
            data: {
                f_name: String(b.f_name).trim(),
                l_name: String(b.l_name || '').trim(),
                email: b.email ? String(b.email).trim() : null,
                phone,
                password: hash,
                earning: b.earning === '0' || b.earning === 0 ? 0 : 1,
                zone_id: b.zone_id ? BigInt(b.zone_id) : null,
                vehicle_id: b.vehicle_id ? BigInt(b.vehicle_id) : null,
                identity_type: b.identity_type || 'passport',
                identity_number: b.identity_number ? String(b.identity_number).trim() : '',
                image: files?.image?.[0]?.filename || null,
                identity_image: files?.identity_image?.length
                    ? JSON.stringify(files.identity_image.map((f) => f.filename))
                    : '[]',
                type: 'zone_wise',
                application_status: 'approved',
                status: 1,
                active: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Deliveryman added successfully', data: created };
    }
    async deleteDeliveryMan(id) {
        await this.prisma.delivery_men.delete({ where: { id: BigInt(id) } });
        return { message: 'Deliveryman deleted successfully' };
    }
    async dmReviews(deliverymanId, dmId, orderBy, sort, search, page, limit) {
        const selectedDm = deliverymanId || dmId;
        const where = {};
        if (selectedDm && selectedDm !== 'all')
            where.delivery_man_id = BigInt(selectedDm);
        const sortMode = orderBy || sort || 'latest';
        const orderClause = sortMode === 'desc' || sortMode === 'high'
            ? { rating: 'desc' }
            : sortMode === 'asc' || sortMode === 'low'
                ? { rating: 'asc' }
                : { id: 'desc' };
        const [reviews, dms, users] = await Promise.all([
            this.prisma.d_m_reviews.findMany({ where, orderBy: orderClause }),
            this.prisma.delivery_men.findMany({
                where: { application_status: 'approved' },
                select: { id: true, f_name: true, l_name: true, phone: true, image: true, email: true },
                orderBy: { id: 'asc' },
            }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
        ]);
        const dmMap = new Map(dms.map((d) => [String(d.id), d]));
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        let allData = reviews.map((r) => {
            const dm = dmMap.get(String(r.delivery_man_id));
            return {
                ...r,
                dm_name: dm ? `${dm.f_name || ''} ${dm.l_name || ''}`.trim() : 'Deliveryman',
                dm_phone: dm?.phone || '',
                dm_email: dm?.email || '',
                dm_image: dm?.image || null,
                customer_name: uMap.get(String(r.user_id)) || null,
            };
        });
        if (search && search.trim()) {
            const q = search.trim().toLowerCase();
            allData = allData.filter((r) => r.dm_name.toLowerCase().includes(q) ||
                r.dm_phone.toLowerCase().includes(q) ||
                r.dm_email.toLowerCase().includes(q) ||
                (r.customer_name || '').toLowerCase().includes(q) ||
                String(r.order_id).includes(q));
        }
        const total = allData.length;
        const pageNum = Math.max(1, Number(page || 1));
        const take = Math.min(200, Math.max(1, Number(limit || 25)));
        const skip = (pageNum - 1) * take;
        const data = allData.slice(skip, skip + take);
        return { total, page: pageNum, limit: take, delivery_men: dms, data };
    }
    buildDurationRange(duration, from, to) {
        const now = new Date();
        if (duration === 'this_year') {
            return { gte: new Date(now.getFullYear(), 0, 1), lte: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999) };
        }
        if (duration === 'previous_year') {
            return {
                gte: new Date(now.getFullYear() - 1, 0, 1),
                lte: new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999),
            };
        }
        if (duration === 'this_month') {
            return { gte: new Date(now.getFullYear(), now.getMonth(), 1), lte: now };
        }
        if (duration === 'this_week') {
            const start = new Date(now);
            start.setDate(now.getDate() - now.getDay());
            start.setHours(0, 0, 0, 0);
            return { gte: start, lte: now };
        }
        if (duration === 'custom' && (from || to)) {
            const range = {};
            if (from)
                range.gte = new Date(`${from}T00:00:00.000Z`);
            if (to)
                range.lte = new Date(`${to}T23:59:59.999Z`);
            return range;
        }
        return null;
    }
    async customersList(search, status, filter, sortBy, orderWise, orderFrom, orderTo, joinFrom, joinTo, showLimit, page, limitStr) {
        const where = {};
        const effStatus = filter || status;
        if (effStatus === '1' || effStatus === 'active')
            where.status = 1;
        if (effStatus === '0' || effStatus === 'blocked')
            where.status = 0;
        if (joinFrom || joinTo) {
            where.created_at = {};
            if (joinFrom)
                where.created_at.gte = new Date(`${joinFrom}T00:00:00.000Z`);
            if (joinTo)
                where.created_at.lte = new Date(`${joinTo}T23:59:59.999Z`);
        }
        if (orderFrom || orderTo) {
            const ordDateWhere = {};
            if (orderFrom)
                ordDateWhere.gte = new Date(`${orderFrom}T00:00:00.000Z`);
            if (orderTo)
                ordDateWhere.lte = new Date(`${orderTo}T23:59:59.999Z`);
            const matchedOrders = await this.prisma.orders.findMany({
                where: { created_at: ordDateWhere, user_id: { not: null } },
                select: { user_id: true },
                distinct: ['user_id'],
            });
            const ids = matchedOrders.map((o) => o.user_id).filter(Boolean);
            where.id = { in: ids.length ? ids : [BigInt(-1)] };
        }
        if (search && search.trim()) {
            const q = search.trim();
            where.OR = [
                { f_name: { contains: q, mode: 'insensitive' } },
                { l_name: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
                { phone: { contains: q, mode: 'insensitive' } },
            ];
        }
        const effSort = orderWise || sortBy || 'latest';
        const [users, addresses, orderAgg] = await Promise.all([
            this.prisma.users.findMany({
                where,
                orderBy: effSort === 'oldest'
                    ? { id: 'asc' }
                    : effSort === 'top' || effSort === 'order_count'
                        ? { order_count: 'desc' }
                        : { id: 'desc' },
            }),
            this.prisma.customer_addresses.findMany({ select: { user_id: true, pincode: true } }),
            this.prisma.orders.groupBy({
                by: ['user_id'],
                _sum: { order_amount: true },
                _count: { id: true },
            }),
        ]);
        const pinMap = new Map();
        for (const a of addresses) {
            if (a.user_id && a.pincode) {
                const k = String(a.user_id);
                const list = pinMap.get(k) || [];
                if (list.length < 5)
                    list.push(a.pincode);
                pinMap.set(k, list);
            }
        }
        const ordMap = new Map();
        for (const o of orderAgg) {
            if (o.user_id) {
                ordMap.set(String(o.user_id), {
                    count: o._count.id,
                    amount: Number(o._sum.order_amount || 0),
                });
            }
        }
        let mapped = users.map((u) => {
            const ord = ordMap.get(String(u.id));
            return {
                ...u,
                pincodes: pinMap.get(String(u.id)) || [],
                total_orders: ord?.count ?? u.order_count ?? 0,
                total_order_amount: ord?.amount ?? 0,
            };
        });
        if (effSort === 'order_amount') {
            mapped.sort((a, b) => b.total_order_amount - a.total_order_amount);
        }
        else if (effSort === 'top' || effSort === 'order_count') {
            mapped.sort((a, b) => b.total_orders - a.total_orders);
        }
        const cap = showLimit && Number(showLimit) > 0 ? Number(showLimit) : 0;
        if (cap > 0)
            mapped = mapped.slice(0, cap);
        const total = mapped.length;
        const pageNum = Math.max(1, Number(page || 1));
        const take = limitStr && Number(limitStr) > 0 ? Math.min(500, Number(limitStr)) : 25;
        const skip = (pageNum - 1) * take;
        const data = mapped.slice(skip, skip + take);
        return { total, page: pageNum, limit: take, data };
    }
    async toggleCustomer(id, status) {
        const next = Number(status) ? 1 : 0;
        const updated = await this.prisma.users.update({
            where: { id: BigInt(id) },
            data: { status: next, updated_at: new Date() },
        });
        return {
            message: next ? 'Customer unblocked successfully' : 'Customer blocked successfully',
            data: updated,
        };
    }
    async walletReport(type, customerId, duration, from, to, search, page, limit) {
        const where = {};
        if (type && type !== 'all')
            where.transaction_type = type;
        if (customerId && customerId !== 'all')
            where.user_id = BigInt(customerId);
        const range = this.buildDurationRange(duration, from, to);
        if (range)
            where.created_at = range;
        const [txns, users] = await Promise.all([
            this.prisma.wallet_transactions.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true, phone: true } }),
        ]);
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim() || u.phone || 'Customer']));
        let totalDebit = 0;
        let totalCredit = 0;
        let fundByAdmin = 0;
        let orderRefund = 0;
        let loyaltyPoint = 0;
        let orderPlace = 0;
        let allData = txns.map((t) => {
            const c = Number(t.credit || 0);
            const d = Number(t.debit || 0);
            totalCredit += c;
            totalDebit += d;
            if (t.transaction_type === 'add_fund_by_admin')
                fundByAdmin += c;
            if (t.transaction_type === 'order_refund')
                orderRefund += c;
            if (t.transaction_type === 'loyalty_point')
                loyaltyPoint += c;
            if (t.transaction_type === 'order_place')
                orderPlace += d;
            return {
                ...t,
                credit: c,
                debit: d,
                admin_bonus: Number(t.admin_bonus || 0),
                balance: Number(t.balance || 0),
                customer_name: t.user_id ? uMap.get(String(t.user_id)) || 'Not found' : 'Not found',
            };
        });
        if (search && search.trim()) {
            const q = search.trim().toLowerCase();
            allData = allData.filter((t) => t.customer_name.toLowerCase().includes(q) || t.transaction_id.toLowerCase().includes(q));
        }
        const total = allData.length;
        const pageNum = Math.max(1, Number(page || 1));
        const take = Math.min(200, Math.max(1, Number(limit || 25)));
        const skip = (pageNum - 1) * take;
        const data = allData.slice(skip, skip + take);
        return {
            total,
            page: pageNum,
            limit: take,
            summary: {
                debit: totalDebit,
                credit: totalCredit,
                fund_by_admin: fundByAdmin,
                order_refund: orderRefund,
                loyalty_point: loyaltyPoint,
                order_place: orderPlace,
            },
            customers: users.slice(0, 500),
            data,
        };
    }
    async addWalletFund(b) {
        if (!b.customer_id || !b.amount)
            throw new common_1.BadRequestException('Customer and amount are required');
        const amt = Number(b.amount);
        if (Number.isNaN(amt) || amt <= 0)
            throw new common_1.BadRequestException('Amount must be greater than 0');
        const uid = BigInt(b.customer_id);
        const user = await this.prisma.users.findUnique({ where: { id: uid } });
        if (!user)
            throw new common_1.NotFoundException('Customer not found');
        const newBal = Number(user.wallet_balance || 0) + amt;
        await this.prisma.users.update({ where: { id: uid }, data: { wallet_balance: newBal } });
        const txn = await this.prisma.wallet_transactions.create({
            data: {
                user_id: uid,
                transaction_id: (0, crypto_1.randomUUID)(),
                credit: amt,
                debit: 0,
                admin_bonus: 0,
                balance: newBal,
                transaction_type: 'add_fund_by_admin',
                reference: b.reference || 'Admin added fund',
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Fund added successfully', data: txn };
    }
    async walletBonusList(search) {
        const where = {};
        if (search)
            where.title = { contains: search, mode: 'insensitive' };
        const rows = await this.prisma.wallet_bonuses.findMany({ where, orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async createWalletBonus(b) {
        if (!b.title)
            throw new common_1.BadRequestException('Bonus title is required');
        const created = await this.prisma.wallet_bonuses.create({
            data: {
                title: String(b.title).trim(),
                description: b.description || '',
                bonus_type: b.bonus_type || 'percentage',
                bonus_amount: Number(b.bonus_amount || 0),
                minimum_add_amount: Number(b.minimum_add_amount || 0),
                maximum_bonus_amount: Number(b.maximum_bonus_amount || 0),
                start_date: b.start_date ? new Date(b.start_date) : null,
                end_date: b.end_date ? new Date(b.end_date) : null,
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Wallet bonus created', data: created };
    }
    async toggleWalletBonus(id, status) {
        const updated = await this.prisma.wallet_bonuses.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Status updated', data: updated };
    }
    async deleteWalletBonus(id) {
        await this.prisma.wallet_bonuses.delete({ where: { id: BigInt(id) } });
        return { message: 'Bonus deleted' };
    }
    async loyaltyReport(type, customerId, duration, from, to, page, limit) {
        const where = {};
        if (type && type !== 'all')
            where.transaction_type = type;
        if (customerId && customerId !== 'all')
            where.user_id = BigInt(customerId);
        const range = this.buildDurationRange(duration, from, to);
        if (range)
            where.created_at = range;
        const [txns, users] = await Promise.all([
            this.prisma.loyalty_point_transactions.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true, phone: true } }),
        ]);
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        let earned = 0;
        let converted = 0;
        const allData = txns.map((t) => {
            const c = Number(t.credit || 0);
            const d = Number(t.debit || 0);
            earned += c;
            converted += d;
            return {
                ...t,
                credit: c,
                debit: d,
                balance: Number(t.balance || 0),
                customer_name: t.user_id ? uMap.get(String(t.user_id)) || 'Not found' : 'Not found',
            };
        });
        const total = allData.length;
        const pageNum = Math.max(1, Number(page || 1));
        const take = Math.min(200, Math.max(1, Number(limit || 25)));
        const skip = (pageNum - 1) * take;
        const data = allData.slice(skip, skip + take);
        return {
            total,
            page: pageNum,
            limit: take,
            summary: { points_earned: earned, points_converted: converted, current_points: earned - converted },
            customers: users.slice(0, 500),
            data,
        };
    }
    async subscribedList(search, sortBy, joinFrom, joinTo, showLimit, page, limitStr) {
        const where = {};
        if (search && search.trim())
            where.email = { contains: search.trim(), mode: 'insensitive' };
        if (joinFrom || joinTo) {
            where.created_at = {};
            if (joinFrom)
                where.created_at.gte = new Date(`${joinFrom}T00:00:00.000Z`);
            if (joinTo)
                where.created_at.lte = new Date(`${joinTo}T23:59:59.999Z`);
        }
        let rows = await this.prisma.newsletters.findMany({
            where,
            orderBy: sortBy === 'oldest' ? { id: 'asc' } : { id: 'desc' },
        });
        const cap = showLimit && Number(showLimit) > 0 ? Number(showLimit) : 0;
        if (cap > 0)
            rows = rows.slice(0, cap);
        const total = rows.length;
        const pageNum = Math.max(1, Number(page || 1));
        const take = limitStr && Number(limitStr) > 0 ? Math.min(200, Number(limitStr)) : 25;
        const skip = (pageNum - 1) * take;
        const data = rows.slice(skip, skip + take);
        return { total, page: pageNum, limit: take, data };
    }
    async contactList(search) {
        const where = {};
        if (search) {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { subject: { contains: search, mode: 'insensitive' } },
            ];
        }
        const rows = await this.prisma.contacts.findMany({ where, orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async markContactSeen(id) {
        const updated = await this.prisma.contacts.update({
            where: { id: BigInt(id) },
            data: { seen: 1, updated_at: new Date() },
        });
        return { message: 'Marked as seen', data: updated };
    }
    async deleteContact(id) {
        await this.prisma.contacts.delete({ where: { id: BigInt(id) } });
        return { message: 'Contact message deleted' };
    }
    async rolesList(search) {
        const where = { id: { not: BigInt(1) } };
        if (search)
            where.name = { contains: search, mode: 'insensitive' };
        const rows = await this.prisma.admin_roles.findMany({ where, orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async createRole(b) {
        if (!b.name)
            throw new common_1.BadRequestException('Role name is required');
        const created = await this.prisma.admin_roles.create({
            data: {
                name: String(b.name).trim(),
                modules: JSON.stringify(Array.isArray(b.modules) ? b.modules : []),
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Role created successfully', data: created };
    }
    async getRole(id) {
        const role = await this.prisma.admin_roles.findUnique({
            where: { id: BigInt(id) },
        });
        if (!role)
            throw new common_1.BadRequestException('Role not found');
        return { data: role };
    }
    async updateRole(id, b) {
        if (!b.name)
            throw new common_1.BadRequestException('Role name is required');
        const updated = await this.prisma.admin_roles.update({
            where: { id: BigInt(id) },
            data: {
                name: String(b.name).trim(),
                modules: JSON.stringify(Array.isArray(b.modules) ? b.modules : []),
                updated_at: new Date(),
            },
        });
        return { message: 'Role updated successfully', data: updated };
    }
    async deleteRole(id) {
        await this.prisma.admin_roles.delete({ where: { id: BigInt(id) } });
        return { message: 'Role deleted' };
    }
    async employeeList(search) {
        const where = { role_id: { not: BigInt(1) } };
        if (search) {
            where.OR = [
                { f_name: { contains: search, mode: 'insensitive' } },
                { l_name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
            ];
        }
        const [emps, roles, zones] = await Promise.all([
            this.prisma.admins.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.admin_roles.findMany({ where: { id: { not: BigInt(1) } } }),
            this.prisma.zones.findMany({ select: { id: true, name: true } }),
        ]);
        const rMap = new Map(roles.map((r) => [String(r.id), r.name]));
        const data = emps.map((e) => ({
            ...e,
            role_name: rMap.get(String(e.role_id)) || 'Employee',
        }));
        return { total: data.length, roles, zones, data };
    }
    async storeEmployee(b, files) {
        if (!b.f_name || !b.email || !b.password || !b.role_id) {
            throw new common_1.BadRequestException('First name, email, role and password are required');
        }
        const hash = await bcrypt.hash(String(b.password), 10);
        const created = await this.prisma.admins.create({
            data: {
                f_name: String(b.f_name).trim(),
                l_name: String(b.l_name || '').trim(),
                phone: b.phone || null,
                email: String(b.email).trim(),
                password: hash,
                role_id: BigInt(b.role_id),
                zone_id: b.zone_id && b.zone_id !== 'all' ? BigInt(b.zone_id) : null,
                image: files?.image?.[0]?.filename || null,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Employee added successfully', data: created };
    }
    async deleteEmployee(id) {
        await this.prisma.admins.delete({ where: { id: BigInt(id) } });
        return { message: 'Employee deleted' };
    }
};
exports.AdminUsersController = AdminUsersController;
__decorate([
    (0, common_1.Get)('cashback'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "cashbackList", null);
__decorate([
    (0, common_1.Get)('cashback/customers'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "cashbackCustomers", null);
__decorate([
    (0, common_1.Get)('cashback/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "cashbackDetail", null);
__decorate([
    (0, common_1.Post)('cashback'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "createCashback", null);
__decorate([
    (0, common_1.Put)('cashback/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "updateCashback", null);
__decorate([
    (0, common_1.Put)('cashback/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "toggleCashback", null);
__decorate([
    (0, common_1.Delete)('cashback/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "deleteCashback", null);
__decorate([
    (0, common_1.Get)('delivery-man/vehicle'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "vehiclesList", null);
__decorate([
    (0, common_1.Post)('delivery-man/vehicle'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "createVehicle", null);
__decorate([
    (0, common_1.Put)('delivery-man/vehicle/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "updateVehicle", null);
__decorate([
    (0, common_1.Put)('delivery-man/vehicle/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "toggleVehicle", null);
__decorate([
    (0, common_1.Delete)('delivery-man/vehicle/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "deleteVehicle", null);
__decorate([
    (0, common_1.Get)('delivery-man/new'),
    __param(0, (0, common_1.Query)('tab')),
    __param(1, (0, common_1.Query)('zone_id')),
    __param(2, (0, common_1.Query)('search')),
    __param(3, (0, common_1.Query)('page')),
    __param(4, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "newDeliveryMen", null);
__decorate([
    (0, common_1.Put)('delivery-man/:id/application'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "updateDmApplication", null);
__decorate([
    (0, common_1.Put)('delivery-man/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "updateDmStatus", null);
__decorate([
    (0, common_1.Put)('delivery-man/:id/earning'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('earning')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "updateDmEarning", null);
__decorate([
    (0, common_1.Get)('delivery-man/edit/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "editDeliveryManDetail", null);
__decorate([
    (0, common_1.Get)('delivery-man/preview/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('tab')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('date')),
    __param(5, (0, common_1.Query)('search')),
    __param(6, (0, common_1.Query)('conversation_with')),
    __param(7, (0, common_1.Query)('conversation_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String, String, String, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "previewDeliveryMan", null);
__decorate([
    (0, common_1.Put)('delivery-man/:id'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileFieldsInterceptor)([
        { name: 'image', maxCount: 1 },
        { name: 'identity_image', maxCount: 5 },
    ], { storage: makeStorage('delivery-man') })),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.UploadedFiles)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "updateDeliveryMan", null);
__decorate([
    (0, common_1.Get)('customer/view/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('search')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "viewCustomer", null);
__decorate([
    (0, common_1.Get)('delivery-man/list'),
    __param(0, (0, common_1.Query)('filter')),
    __param(1, (0, common_1.Query)('type')),
    __param(2, (0, common_1.Query)('job_type')),
    __param(3, (0, common_1.Query)('zone_id')),
    __param(4, (0, common_1.Query)('search')),
    __param(5, (0, common_1.Query)('page')),
    __param(6, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "deliveryManList", null);
__decorate([
    (0, common_1.Post)('delivery-man/store'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileFieldsInterceptor)([
        { name: 'image', maxCount: 1 },
        { name: 'identity_image', maxCount: 5 },
    ], { storage: makeStorage('delivery-man') })),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.UploadedFiles)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "storeDeliveryMan", null);
__decorate([
    (0, common_1.Delete)('delivery-man/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "deleteDeliveryMan", null);
__decorate([
    (0, common_1.Get)('delivery-man/reviews'),
    __param(0, (0, common_1.Query)('deliveryman_id')),
    __param(1, (0, common_1.Query)('dm_id')),
    __param(2, (0, common_1.Query)('order_by')),
    __param(3, (0, common_1.Query)('sort')),
    __param(4, (0, common_1.Query)('search')),
    __param(5, (0, common_1.Query)('page')),
    __param(6, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "dmReviews", null);
__decorate([
    (0, common_1.Get)('customer/list'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('status')),
    __param(2, (0, common_1.Query)('filter')),
    __param(3, (0, common_1.Query)('sort_by')),
    __param(4, (0, common_1.Query)('order_wise')),
    __param(5, (0, common_1.Query)('order_from')),
    __param(6, (0, common_1.Query)('order_to')),
    __param(7, (0, common_1.Query)('join_from')),
    __param(8, (0, common_1.Query)('join_to')),
    __param(9, (0, common_1.Query)('show_limit')),
    __param(10, (0, common_1.Query)('page')),
    __param(11, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "customersList", null);
__decorate([
    (0, common_1.Put)('customer/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "toggleCustomer", null);
__decorate([
    (0, common_1.Get)('customer/wallet/report'),
    __param(0, (0, common_1.Query)('type')),
    __param(1, (0, common_1.Query)('customer_id')),
    __param(2, (0, common_1.Query)('duration')),
    __param(3, (0, common_1.Query)('from')),
    __param(4, (0, common_1.Query)('to')),
    __param(5, (0, common_1.Query)('search')),
    __param(6, (0, common_1.Query)('page')),
    __param(7, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "walletReport", null);
__decorate([
    (0, common_1.Post)('customer/wallet/add-fund'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "addWalletFund", null);
__decorate([
    (0, common_1.Get)('customer/wallet/bonus'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "walletBonusList", null);
__decorate([
    (0, common_1.Post)('customer/wallet/bonus'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "createWalletBonus", null);
__decorate([
    (0, common_1.Put)('customer/wallet/bonus/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "toggleWalletBonus", null);
__decorate([
    (0, common_1.Delete)('customer/wallet/bonus/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "deleteWalletBonus", null);
__decorate([
    (0, common_1.Get)('customer/loyalty-point/report'),
    __param(0, (0, common_1.Query)('type')),
    __param(1, (0, common_1.Query)('customer_id')),
    __param(2, (0, common_1.Query)('duration')),
    __param(3, (0, common_1.Query)('from')),
    __param(4, (0, common_1.Query)('to')),
    __param(5, (0, common_1.Query)('page')),
    __param(6, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "loyaltyReport", null);
__decorate([
    (0, common_1.Get)('customer/subscribed'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('sort_by')),
    __param(2, (0, common_1.Query)('join_from')),
    __param(3, (0, common_1.Query)('join_to')),
    __param(4, (0, common_1.Query)('show_limit')),
    __param(5, (0, common_1.Query)('page')),
    __param(6, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "subscribedList", null);
__decorate([
    (0, common_1.Get)('contact/list'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "contactList", null);
__decorate([
    (0, common_1.Put)('contact/:id/seen'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "markContactSeen", null);
__decorate([
    (0, common_1.Delete)('contact/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "deleteContact", null);
__decorate([
    (0, common_1.Get)('custom-role/list'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "rolesList", null);
__decorate([
    (0, common_1.Post)('custom-role/create'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "createRole", null);
__decorate([
    (0, common_1.Get)('custom-role/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "getRole", null);
__decorate([
    (0, common_1.Put)('custom-role/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "updateRole", null);
__decorate([
    (0, common_1.Delete)('custom-role/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "deleteRole", null);
__decorate([
    (0, common_1.Get)('employee/list'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "employeeList", null);
__decorate([
    (0, common_1.Post)('employee/store'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileFieldsInterceptor)([{ name: 'image', maxCount: 1 }], { storage: makeStorage('admin') })),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.UploadedFiles)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "storeEmployee", null);
__decorate([
    (0, common_1.Delete)('employee/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "deleteEmployee", null);
exports.AdminUsersController = AdminUsersController = __decorate([
    (0, common_1.Controller)('admin/users'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AdminUsersController);
//# sourceMappingURL=admin-users.controller.js.map