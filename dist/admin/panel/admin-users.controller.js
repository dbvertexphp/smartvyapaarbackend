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
    async cashbackList(search) {
        const where = {};
        if (search)
            where.title = { contains: search, mode: 'insensitive' };
        const rows = await this.prisma.cash_backs.findMany({ where, orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async createCashback(b) {
        if (!b.title)
            throw new common_1.BadRequestException('Title is required');
        const created = await this.prisma.cash_backs.create({
            data: {
                title: String(b.title).trim(),
                customer_id: b.customer_id ? JSON.stringify(Array.isArray(b.customer_id) ? b.customer_id : [b.customer_id]) : '["all"]',
                cashback_type: b.cashback_type || 'percentage',
                cashback_amount: Number(b.cashback_amount || 0),
                min_purchase: Number(b.min_purchase || 0),
                max_discount: Number(b.max_discount || 0),
                start_date: b.start_date ? new Date(b.start_date) : null,
                end_date: b.end_date ? new Date(b.end_date) : null,
                same_user_limit: Number(b.same_user_limit || 1),
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Cashback created', data: created };
    }
    async updateCashback(id, b) {
        const updated = await this.prisma.cash_backs.update({
            where: { id: BigInt(id) },
            data: {
                ...(b.title !== undefined ? { title: String(b.title).trim() } : {}),
                ...(b.cashback_type !== undefined ? { cashback_type: b.cashback_type } : {}),
                ...(b.cashback_amount !== undefined ? { cashback_amount: Number(b.cashback_amount) } : {}),
                ...(b.min_purchase !== undefined ? { min_purchase: Number(b.min_purchase) } : {}),
                ...(b.max_discount !== undefined ? { max_discount: Number(b.max_discount) } : {}),
                ...(b.start_date ? { start_date: new Date(b.start_date) } : {}),
                ...(b.end_date ? { end_date: new Date(b.end_date) } : {}),
                ...(b.same_user_limit !== undefined ? { same_user_limit: Number(b.same_user_limit) } : {}),
                updated_at: new Date(),
            },
        });
        return { message: 'Cashback updated', data: updated };
    }
    async toggleCashback(id, status) {
        const updated = await this.prisma.cash_backs.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Status updated', data: updated };
    }
    async deleteCashback(id) {
        await this.prisma.cash_backs.delete({ where: { id: BigInt(id) } });
        return { message: 'Cashback deleted' };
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
    async newDeliveryMen(tab = 'pending', zoneId, search) {
        const where = { application_status: tab === 'denied' ? 'denied' : 'pending' };
        if (zoneId && zoneId !== 'all')
            where.zone_id = BigInt(zoneId);
        if (search) {
            where.OR = [
                { f_name: { contains: search, mode: 'insensitive' } },
                { l_name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
            ];
        }
        const [rows, zones] = await Promise.all([
            this.prisma.delivery_men.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.zones.findMany({ select: { id: true, name: true } }),
        ]);
        const zMap = new Map(zones.map((z) => [String(z.id), z.name]));
        const data = rows.map((d) => ({
            ...d,
            zone_name: d.zone_id ? zMap.get(String(d.zone_id)) || 'N/A' : 'N/A',
            job_type: d.earning === 1 ? 'Freelancer' : 'Salary based',
        }));
        return { total: data.length, zones, data };
    }
    async updateDmApplication(id, status) {
        const updated = await this.prisma.delivery_men.update({
            where: { id: BigInt(id) },
            data: {
                application_status: status === 'approved' ? 'approved' : 'denied',
                status: status === 'approved' ? 1 : 0,
                updated_at: new Date(),
            },
        });
        return { message: `Deliveryman ${status}`, data: updated };
    }
    async previewDeliveryMan(id) {
        const dmId = BigInt(id);
        const [dm, orders, reviews] = await Promise.all([
            this.prisma.delivery_men.findUnique({ where: { id: dmId } }),
            this.prisma.orders.findMany({
                where: { delivery_man_id: dmId },
                orderBy: { id: 'desc' },
                take: 30,
                select: { id: true, order_amount: true, order_status: true, payment_status: true, created_at: true },
            }),
            this.prisma.d_m_reviews.findMany({
                where: { delivery_man_id: dmId },
                orderBy: { id: 'desc' },
                take: 20,
            }),
        ]);
        if (!dm)
            throw new common_1.BadRequestException('Deliveryman not found');
        const zone = dm.zone_id ? await this.prisma.zones.findUnique({ where: { id: dm.zone_id }, select: { id: true, name: true } }) : null;
        const avg = reviews.length ? Number((reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length).toFixed(1)) : 0;
        return {
            data: {
                ...dm,
                zone_name: zone?.name || 'N/A',
                avg_rating: avg,
                orders: orders.map((o) => ({ ...o, order_amount: Number(o.order_amount || 0) })),
                reviews,
            },
        };
    }
    async updateDeliveryMan(id, b) {
        const updated = await this.prisma.delivery_men.update({
            where: { id: BigInt(id) },
            data: {
                ...(b.f_name !== undefined ? { f_name: String(b.f_name).trim() } : {}),
                ...(b.l_name !== undefined ? { l_name: String(b.l_name).trim() } : {}),
                ...(b.email !== undefined ? { email: b.email || null } : {}),
                ...(b.phone !== undefined ? { phone: String(b.phone).trim() } : {}),
                ...(b.zone_id ? { zone_id: BigInt(b.zone_id) } : {}),
                ...(b.earning !== undefined ? { earning: Number(b.earning) } : {}),
                ...(b.status !== undefined ? { status: Number(b.status) } : {}),
                updated_at: new Date(),
            },
        });
        return { message: 'Deliveryman updated', data: updated };
    }
    async viewCustomer(id) {
        const uid = BigInt(id);
        const [user, orders] = await Promise.all([
            this.prisma.users.findUnique({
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
            }),
            this.prisma.orders.findMany({
                where: { user_id: uid },
                orderBy: { id: 'desc' },
                take: 50,
                select: { id: true, order_amount: true, order_status: true, payment_status: true, created_at: true },
            }),
        ]);
        if (!user)
            throw new common_1.BadRequestException('Customer not found');
        const totalSpent = orders.reduce((s, o) => s + Number(o.order_amount || 0), 0);
        return {
            data: {
                ...user,
                wallet_balance: Number(user.wallet_balance || 0),
                loyalty_point: Number(user.loyalty_point || 0),
                total_spent: totalSpent,
                orders: orders.map((o) => ({ ...o, order_amount: Number(o.order_amount || 0) })),
            },
        };
    }
    async deliveryManList(type, jobType, zoneId, search) {
        const where = { application_status: 'approved', type: 'zone_wise' };
        if (type === 'active')
            where.status = 1;
        if (type === 'inactive')
            where.status = 0;
        if (jobType === 'freelancer')
            where.earning = 1;
        if (jobType === 'salary_base')
            where.earning = 0;
        if (zoneId && zoneId !== 'all')
            where.zone_id = BigInt(zoneId);
        if (search) {
            where.OR = [
                { f_name: { contains: search, mode: 'insensitive' } },
                { l_name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
            ];
        }
        const [rows, zones, reviews] = await Promise.all([
            this.prisma.delivery_men.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.zones.findMany({ select: { id: true, name: true } }),
            this.prisma.d_m_reviews.findMany({ select: { delivery_man_id: true, rating: true } }),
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
        const data = rows.map((d) => {
            const rr = rMap.get(String(d.id));
            return {
                ...d,
                zone_name: d.zone_id ? zMap.get(String(d.zone_id)) || 'N/A' : 'N/A',
                avg_rating: rr && rr.count > 0 ? Number((rr.sum / rr.count).toFixed(1)) : 0,
            };
        });
        return { total: data.length, zones, data };
    }
    async storeDeliveryMan(b, files) {
        if (!b.f_name || !b.phone || !b.password) {
            throw new common_1.BadRequestException('First name, phone and password are required');
        }
        const hash = await bcrypt.hash(String(b.password), 10);
        const created = await this.prisma.delivery_men.create({
            data: {
                f_name: String(b.f_name).trim(),
                l_name: String(b.l_name || '').trim(),
                email: b.email || null,
                phone: String(b.phone).trim(),
                password: hash,
                earning: b.earning === '0' ? 0 : 1,
                zone_id: b.zone_id ? BigInt(b.zone_id) : null,
                vehicle_id: b.vehicle_id ? BigInt(b.vehicle_id) : null,
                identity_type: b.identity_type || 'passport',
                identity_number: b.identity_number || '',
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
        return { message: 'Deliveryman deleted' };
    }
    async dmReviews(dmId, sort = 'latest', search) {
        const where = {};
        if (dmId && dmId !== 'all')
            where.delivery_man_id = BigInt(dmId);
        const [reviews, dms, users] = await Promise.all([
            this.prisma.d_m_reviews.findMany({
                where,
                orderBy: sort === 'high' ? { rating: 'desc' } : sort === 'low' ? { rating: 'asc' } : { id: 'desc' },
            }),
            this.prisma.delivery_men.findMany({ select: { id: true, f_name: true, l_name: true } }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
        ]);
        const dmMap = new Map(dms.map((d) => [String(d.id), `${d.f_name || ''} ${d.l_name || ''}`.trim()]));
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        let data = reviews.map((r) => ({
            ...r,
            dm_name: dmMap.get(String(r.delivery_man_id)) || 'Deliveryman',
            customer_name: uMap.get(String(r.user_id)) || 'Customer',
        }));
        if (search) {
            const q = search.toLowerCase();
            data = data.filter((r) => r.dm_name.toLowerCase().includes(q) || r.customer_name.toLowerCase().includes(q));
        }
        return { total: data.length, delivery_men: dms, data };
    }
    async customersList(search, status, sortBy, limitStr) {
        const where = {};
        if (status === '1')
            where.status = 1;
        if (status === '0')
            where.status = 0;
        if (search) {
            where.OR = [
                { f_name: { contains: search, mode: 'insensitive' } },
                { l_name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
            ];
        }
        const take = limitStr && Number(limitStr) > 0 ? Number(limitStr) : 1200;
        const [users, addresses, orderAgg] = await Promise.all([
            this.prisma.users.findMany({
                where,
                orderBy: sortBy === 'oldest' ? { id: 'asc' } : sortBy === 'order_count' ? { order_count: 'desc' } : { order_count: 'desc' },
                take,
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
        const data = users.map((u) => {
            const ord = ordMap.get(String(u.id));
            return {
                ...u,
                pincodes: pinMap.get(String(u.id)) || [],
                total_orders: ord?.count ?? u.order_count ?? 0,
                total_order_amount: ord?.amount ?? 0,
            };
        });
        return { total: data.length, data };
    }
    async toggleCustomer(id, status) {
        const updated = await this.prisma.users.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Customer status updated', data: updated };
    }
    async walletReport(type, customerId, search) {
        const where = {};
        if (type && type !== 'all')
            where.transaction_type = type;
        if (customerId && customerId !== 'all')
            where.user_id = BigInt(customerId);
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
        let data = txns.map((t) => {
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
                customer_name: t.user_id ? uMap.get(String(t.user_id)) || 'Customer' : 'Customer',
            };
        });
        if (search) {
            const q = search.toLowerCase();
            data = data.filter((t) => t.customer_name.toLowerCase().includes(q) || t.transaction_id.toLowerCase().includes(q));
        }
        return {
            total: data.length,
            summary: {
                debit: totalDebit,
                credit: totalCredit,
                fund_by_admin: fundByAdmin,
                order_refund: orderRefund,
                loyalty_point: loyaltyPoint,
                order_place: orderPlace,
            },
            customers: users.slice(0, 200),
            data,
        };
    }
    async addWalletFund(b) {
        if (!b.customer_id || !b.amount)
            throw new common_1.BadRequestException('Customer and amount are required');
        const uid = BigInt(b.customer_id);
        const amt = Number(b.amount);
        const user = await this.prisma.users.findUnique({ where: { id: uid } });
        if (!user)
            throw new common_1.BadRequestException('Customer not found');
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
    async loyaltyReport(type, customerId) {
        const where = {};
        if (type && type !== 'all')
            where.transaction_type = type;
        if (customerId && customerId !== 'all')
            where.user_id = BigInt(customerId);
        const [txns, users] = await Promise.all([
            this.prisma.loyalty_point_transactions.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
        ]);
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        let earned = 0;
        let converted = 0;
        const data = txns.map((t) => {
            const c = Number(t.credit || 0);
            const d = Number(t.debit || 0);
            earned += c;
            converted += d;
            return {
                ...t,
                credit: c,
                debit: d,
                balance: Number(t.balance || 0),
                customer_name: t.user_id ? uMap.get(String(t.user_id)) || 'Customer' : 'Customer',
            };
        });
        return {
            total: data.length,
            summary: { points_earned: earned, points_converted: converted, current_points: Math.max(0, earned - converted) },
            customers: users.slice(0, 200),
            data,
        };
    }
    async subscribedList(search, sortBy, limitStr) {
        const where = {};
        if (search)
            where.email = { contains: search, mode: 'insensitive' };
        const take = limitStr && Number(limitStr) > 0 ? Number(limitStr) : 500;
        const rows = await this.prisma.newsletters.findMany({
            where,
            orderBy: sortBy === 'oldest' ? { id: 'asc' } : { id: 'desc' },
            take,
        });
        return { total: rows.length, data: rows };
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
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "cashbackList", null);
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
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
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
    (0, common_1.Get)('delivery-man/preview/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "previewDeliveryMan", null);
__decorate([
    (0, common_1.Put)('delivery-man/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "updateDeliveryMan", null);
__decorate([
    (0, common_1.Get)('customer/view/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "viewCustomer", null);
__decorate([
    (0, common_1.Get)('delivery-man/list'),
    __param(0, (0, common_1.Query)('type')),
    __param(1, (0, common_1.Query)('job_type')),
    __param(2, (0, common_1.Query)('zone_id')),
    __param(3, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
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
    __param(0, (0, common_1.Query)('dm_id')),
    __param(1, (0, common_1.Query)('sort')),
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "dmReviews", null);
__decorate([
    (0, common_1.Get)('customer/list'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('status')),
    __param(2, (0, common_1.Query)('sort_by')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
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
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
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
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminUsersController.prototype, "loyaltyReport", null);
__decorate([
    (0, common_1.Get)('customer/subscribed'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('sort_by')),
    __param(2, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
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