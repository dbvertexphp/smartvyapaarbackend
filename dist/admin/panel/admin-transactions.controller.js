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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminTransactionsController = void 0;
const common_1 = require("@nestjs/common");
const auth_guard_1 = require("../../auth/auth.guard");
const prisma_service_1 = require("../../prisma/prisma.service");
let AdminTransactionsController = class AdminTransactionsController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async disbursements(createdFor = 'store', status = 'all') {
        const where = { created_for: createdFor };
        if (status && status !== 'all')
            where.status = status;
        const rows = await this.prisma.disbursements.findMany({ where, orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async accountTransactions(search) {
        const where = {};
        if (search)
            where.ref = { contains: search, mode: 'insensitive' };
        const [rows, stores, dms] = await Promise.all([
            this.prisma.account_transactions.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.stores.findMany({ select: { id: true, name: true }, take: 200 }),
            this.prisma.delivery_men.findMany({ select: { id: true, f_name: true, l_name: true }, take: 200 }),
        ]);
        const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
        const dMap = new Map(dms.map((d) => [String(d.id), `${d.f_name || ''} ${d.l_name || ''}`.trim()]));
        const data = rows.map((r) => ({
            ...r,
            amount: Number(r.amount || 0),
            from_name: r.from_type === 'store' ? sMap.get(String(r.from_id)) || 'Store' : dMap.get(String(r.from_id)) || 'Deliveryman',
        }));
        return { total: data.length, stores, delivery_men: dms, data };
    }
    async createAccountTxn(b) {
        if (!b.from_id || !b.amount)
            throw new common_1.BadRequestException('Select store/deliveryman and amount');
        const created = await this.prisma.account_transactions.create({
            data: {
                from_type: b.from_type || 'deliveryman',
                from_id: BigInt(b.from_id),
                current_balance: 0,
                amount: Number(b.amount),
                method: b.method || 'Cash',
                ref: b.ref || null,
                type: 'collected',
                created_by: 'admin',
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Cash collected successfully', data: created };
    }
    async provideDmEarnings(search) {
        const [rows, dms] = await Promise.all([
            this.prisma.provide_d_m_earnings.findMany({ orderBy: { id: 'desc' } }),
            this.prisma.delivery_men.findMany({ select: { id: true, f_name: true, l_name: true }, take: 200 }),
        ]);
        const dMap = new Map(dms.map((d) => [String(d.id), `${d.f_name || ''} ${d.l_name || ''}`.trim()]));
        let data = rows.map((r) => ({
            ...r,
            amount: Number(r.amount || 0),
            dm_name: dMap.get(String(r.delivery_man_id)) || 'Deliveryman',
        }));
        if (search) {
            const q = search.toLowerCase();
            data = data.filter((r) => r.dm_name.toLowerCase().includes(q));
        }
        return { total: data.length, delivery_men: dms, data };
    }
    async createProvideDmEarning(b) {
        if (!b.delivery_man_id || !b.amount)
            throw new common_1.BadRequestException('Deliveryman and amount required');
        const created = await this.prisma.provide_d_m_earnings.create({
            data: {
                delivery_man_id: BigInt(b.delivery_man_id),
                amount: Number(b.amount),
                method: b.method || 'cash',
                ref: b.ref || null,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Deliveryman earning provided', data: created };
    }
    async withdrawMethods(search) {
        const where = {};
        if (search)
            where.method_name = { contains: search, mode: 'insensitive' };
        const rows = await this.prisma.withdrawal_methods.findMany({ where, orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async createWithdrawMethod(b) {
        if (!b.method_name)
            throw new common_1.BadRequestException('Method name required');
        const created = await this.prisma.withdrawal_methods.create({
            data: {
                method_name: String(b.method_name).trim(),
                method_fields: JSON.stringify(Array.isArray(b.method_fields) ? b.method_fields : []),
                is_default: b.is_default ? 1 : 0,
                is_active: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Withdraw method created', data: created };
    }
    async toggleWithdrawMethod(id, isActive) {
        const updated = await this.prisma.withdrawal_methods.update({
            where: { id: BigInt(id) },
            data: { is_active: Number(isActive), updated_at: new Date() },
        });
        return { message: 'Updated', data: updated };
    }
    async deleteWithdrawMethod(id) {
        await this.prisma.withdrawal_methods.delete({ where: { id: BigInt(id) } });
        return { message: 'Deleted' };
    }
    async dayWiseReport(moduleId, zoneId, storeId, search) {
        const where = {};
        if (moduleId && moduleId !== 'all')
            where.module_id = BigInt(moduleId);
        if (zoneId && zoneId !== 'all')
            where.zone_id = BigInt(zoneId);
        if (search && /^\d+$/.test(search.trim()))
            where.order_id = BigInt(search.trim());
        const [txns, orders, stores, users, modules, zones] = await Promise.all([
            this.prisma.order_transactions.findMany({ where, orderBy: { id: 'desc' }, take: 1000 }),
            this.prisma.orders.findMany({
                select: {
                    id: true,
                    user_id: true,
                    store_id: true,
                    store_discount_amount: true,
                    coupon_discount_amount: true,
                    ref_bonus_amount: true,
                    total_tax_amount: true,
                    delivery_charge: true,
                    order_amount: true,
                    additional_charge: true,
                    extra_packaging_amount: true,
                },
            }),
            this.prisma.stores.findMany({ select: { id: true, name: true, vendor_id: true } }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
            this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
            this.prisma.zones.findMany({ select: { id: true, name: true } }),
        ]);
        const oMap = new Map(orders.map((o) => [String(o.id), o]));
        const sById = new Map(stores.map((s) => [String(s.id), s.name]));
        const sByVendor = new Map(stores.map((s) => [String(s.vendor_id), s.name]));
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        let completed = 0;
        let refunded = 0;
        let adminEarning = 0;
        let storeEarning = 0;
        let dmEarning = 0;
        let data = txns.map((t) => {
            const ord = oMap.get(String(t.order_id));
            const amt = Number(t.order_amount || 0);
            const sAmt = Number(t.store_amount || 0);
            const aCom = Number(t.admin_commission || 0) - Number(t.admin_expense || 0);
            const dChg = Number(t.delivery_charge || 0);
            if (t.status === 'refunded')
                refunded += amt;
            else
                completed += amt;
            adminEarning += aCom;
            storeEarning += sAmt;
            dmEarning += dChg;
            const sName = (ord?.store_id ? sById.get(String(ord.store_id)) : null) ||
                (t.vendor_id ? sByVendor.get(String(t.vendor_id)) : null) ||
                'Store';
            const cName = ord?.user_id ? uMap.get(String(ord.user_id)) || 'Invalid Customer Data' : 'Invalid Customer Data';
            const itemDiscount = Number(ord?.store_discount_amount || 0);
            const couponDiscount = Number(ord?.coupon_discount_amount || 0);
            const refDiscount = Number(ord?.ref_bonus_amount || t.ref_bonus_amount || 0);
            const totalItemAmt = amt + itemDiscount + couponDiscount + refDiscount - dChg - Number(t.tax || 0);
            return {
                id: t.id,
                order_id: t.order_id,
                store_id: ord?.store_id || null,
                store_name: sName,
                customer_name: cName,
                total_item_amount: Math.max(0, totalItemAmt),
                item_discount: itemDiscount,
                coupon_discount: couponDiscount,
                referral_discount: refDiscount,
                discounted_amount: itemDiscount + couponDiscount + refDiscount,
                tax: Number(t.tax || 0),
                delivery_charge: dChg,
                order_amount: amt,
                admin_discount: Number(t.admin_expense || 0),
                store_discount: Number(t.discount_amount_by_store || itemDiscount),
                admin_commission: Number(t.admin_commission || 0),
                additional_charge: Number(t.additional_charge || 0),
                extra_packaging: Number(t.extra_packaging_amount || 0),
                created_at: t.created_at,
            };
        });
        if (storeId && storeId !== 'all') {
            data = data.filter((r) => String(r.store_id) === String(storeId));
        }
        return {
            total: data.length,
            summary: { completed, refunded, admin_earning: adminEarning, store_earning: storeEarning, dm_earning: dmEarning },
            modules,
            zones,
            stores: stores.slice(0, 150),
            data,
        };
    }
    async itemWiseReport(moduleId, storeId, categoryId, search) {
        const where = { order_count: { gt: 0 } };
        if (moduleId && moduleId !== 'all')
            where.module_id = BigInt(moduleId);
        if (storeId && storeId !== 'all')
            where.store_id = BigInt(storeId);
        if (categoryId && categoryId !== 'all')
            where.category_id = BigInt(categoryId);
        if (search)
            where.name = { contains: search, mode: 'insensitive' };
        const [items, modules, stores, categories, zones, details] = await Promise.all([
            this.prisma.items.findMany({ where, orderBy: { order_count: 'desc' }, take: 500 }),
            this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
            this.prisma.stores.findMany({ select: { id: true, name: true } }),
            this.prisma.categories.findMany({ where: { position: 0 }, select: { id: true, name: true }, take: 150 }),
            this.prisma.zones.findMany({ select: { id: true, name: true } }),
            this.prisma.order_details.groupBy({
                by: ['item_id'],
                _sum: { quantity: true, price: true, discount_on_item: true },
            }),
        ]);
        const mMap = new Map(modules.map((m) => [String(m.id), m.module_name]));
        const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
        const dMap = new Map();
        for (const d of details) {
            if (d.item_id) {
                dMap.set(String(d.item_id), {
                    qty: Number(d._sum.quantity || 0),
                    sold: Number(d._sum.price || 0) * Math.max(1, Number(d._sum.quantity || 1)),
                    disc: Number(d._sum.discount_on_item || 0),
                });
            }
        }
        const data = items.map((it) => {
            const det = dMap.get(String(it.id));
            const sellCount = det?.qty || it.order_count || 0;
            const mrp = Number(it.price || 0);
            const totalSold = mrp * sellCount;
            const discGiven = det?.disc ? det.disc * Math.max(1, Math.round(sellCount / 2)) : 0;
            const avgSale = sellCount > 0 ? Math.max(0, Math.round((totalSold - discGiven) / sellCount)) : mrp;
            return {
                id: it.id,
                name: it.name,
                image: it.image,
                module_name: mMap.get(String(it.module_id)) || '-',
                store_name: sMap.get(String(it.store_id)) || '-',
                stock: it.stock ?? 0,
                sell_count: sellCount,
                mrp,
                total_amount_sold: totalSold,
                total_discount_given: discGiven,
                avg_sale_value: avgSale,
                avg_rating: Number(it.avg_rating || 0),
                rating_count: it.rating_count || 0,
            };
        });
        return { total: data.length, modules, zones, stores: stores.slice(0, 150), categories, data };
    }
    async storeWiseReport(search) {
        const [stores, orders, itemsCount] = await Promise.all([
            this.prisma.stores.findMany({ select: { id: true, name: true } }),
            this.prisma.orders.findMany({
                select: { id: true, store_id: true, order_status: true, order_amount: true, payment_method: true, created_at: true },
            }),
            this.prisma.items.count(),
        ]);
        let canceled = 0;
        let completed = 0;
        let incomplete = 0;
        let cashPay = 0;
        let digitalPay = 0;
        let walletPay = 0;
        let completedTotalAmt = 0;
        const yearMap = new Map();
        const storeAgg = new Map();
        for (const o of orders) {
            const amt = Number(o.order_amount || 0);
            const st = o.order_status || '';
            const yr = o.created_at ? new Date(o.created_at).getFullYear() : 2026;
            yearMap.set(yr, (yearMap.get(yr) || 0) + amt);
            if (st === 'canceled' || st === 'failed')
                canceled++;
            else if (st === 'delivered') {
                completed++;
                completedTotalAmt += amt;
                if (o.payment_method === 'cash_on_delivery')
                    cashPay += amt;
                else if (o.payment_method === 'wallet')
                    walletPay += amt;
                else
                    digitalPay += amt;
            }
            else
                incomplete++;
            if (o.store_id) {
                const k = String(o.store_id);
                const cur = storeAgg.get(k) || { total: 0, delivered: 0, canceled: 0, ongoing: 0, amount: 0 };
                cur.total++;
                cur.amount += amt;
                if (st === 'delivered')
                    cur.delivered++;
                else if (st === 'canceled' || st === 'failed')
                    cur.canceled++;
                else
                    cur.ongoing++;
                storeAgg.set(k, cur);
            }
        }
        let storeRows = stores.map((s) => {
            const a = storeAgg.get(String(s.id)) || { total: 0, delivered: 0, canceled: 0, ongoing: 0, amount: 0 };
            const pct = (n) => (a.total > 0 ? Math.round((n / a.total) * 100) : 0);
            return {
                id: s.id,
                name: s.name,
                total_order: a.total,
                total_delivered: a.delivered,
                total_amount: a.amount,
                completion_rate: pct(a.delivered),
                ongoing_rate: pct(a.ongoing),
                cancelation_rate: pct(a.canceled),
                refund_request: 0,
            };
        });
        storeRows.sort((a, b) => b.total_order - a.total_order);
        if (search) {
            const q = search.toLowerCase();
            storeRows = storeRows.filter((s) => s.name.toLowerCase().includes(q));
        }
        const years = Array.from(yearMap.entries()).sort((a, b) => a[0] - b[0]);
        return {
            total: storeRows.length,
            kpis: {
                registered_stores: stores.length,
                total_orders: orders.length,
                canceled,
                incomplete,
                completed,
                new_items: itemsCount,
                avg_order_value: completed > 0 ? Math.round(completedTotalAmt / completed) : 0,
            },
            payment_stats: {
                total: completedTotalAmt,
                cash: cashPay,
                digital: digitalPay,
                wallet: walletPay,
            },
            yearly_chart: {
                labels: years.map((y) => String(y[0])),
                values: years.map((y) => Math.round(y[1])),
            },
            data: storeRows,
        };
    }
    async expenseReport(search, type) {
        const where = {};
        if (type && type !== 'all')
            where.type = type;
        if (search && /^\d+$/.test(search.trim()))
            where.order_id = BigInt(search.trim());
        const [rows, users, modules, zones, stores] = await Promise.all([
            this.prisma.expenses.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
            this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
            this.prisma.zones.findMany({ select: { id: true, name: true } }),
            this.prisma.stores.findMany({ select: { id: true, name: true }, take: 150 }),
        ]);
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        const data = rows.map((r) => ({
            ...r,
            amount: Number(r.amount || 0),
            customer_name: r.user_id ? uMap.get(String(r.user_id)) || null : null,
        }));
        return { total: data.length, modules, zones, stores, customers: users.slice(0, 150), data };
    }
    async disbursementReport(tab = 'store') {
        const [rows, zones, modules, stores] = await Promise.all([
            this.prisma.disbursements.findMany({ where: { created_for: tab }, orderBy: { id: 'desc' } }),
            this.prisma.zones.findMany({ select: { id: true, name: true } }),
            this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
            this.prisma.stores.findMany({ select: { id: true, name: true }, take: 150 }),
        ]);
        let pending = 0, completed = 0, canceled = 0;
        for (const r of rows) {
            if (r.status === 'pending')
                pending += r.total_amount;
            else if (r.status === 'completed')
                completed += r.total_amount;
            else if (r.status === 'canceled')
                canceled += r.total_amount;
        }
        return { total: rows.length, summary: { pending, completed, canceled }, zones, modules, stores, data: rows };
    }
    async orderReport(moduleId, zoneId, storeId, search) {
        const where = {};
        if (moduleId && moduleId !== 'all')
            where.module_id = BigInt(moduleId);
        if (zoneId && zoneId !== 'all')
            where.zone_id = BigInt(zoneId);
        if (storeId && storeId !== 'all')
            where.store_id = BigInt(storeId);
        if (search && /^\d+$/.test(search.trim()))
            where.id = BigInt(search.trim());
        const [orders, stores, users, modules, zones] = await Promise.all([
            this.prisma.orders.findMany({ where, orderBy: { id: 'desc' }, take: 1500 }),
            this.prisma.stores.findMany({ select: { id: true, name: true } }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
            this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
            this.prisma.zones.findMany({ select: { id: true, name: true } }),
        ]);
        const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        let inProgress = 0, onTheWay = 0, delivered = 0, failed = 0, refunded = 0, canceled = 0;
        const data = orders.map((o) => {
            const st = o.order_status || '';
            if (st === 'delivered')
                delivered++;
            else if (st === 'canceled')
                canceled++;
            else if (st === 'failed')
                failed++;
            else if (st === 'refunded')
                refunded++;
            else if (st === 'picked_up')
                onTheWay++;
            else
                inProgress++;
            const itemDisc = Number(o.store_discount_amount || 0);
            const couponDisc = Number(o.coupon_discount_amount || 0);
            const refDisc = Number(o.ref_bonus_amount || 0);
            return {
                id: o.id,
                store_name: o.store_id ? sMap.get(String(o.store_id)) || 'Store' : 'Store',
                customer_name: o.user_id ? uMap.get(String(o.user_id)) || 'Invalid Customer Data' : 'Invalid Customer Data',
                total_item_amount: Number(o.order_amount || 0) + itemDisc + couponDisc + refDisc - Number(o.delivery_charge || 0),
                payment_status: o.payment_status,
                item_discount: itemDisc,
                coupon_discount: couponDisc,
                referral_discount: refDisc,
                discounted_amount: itemDisc + couponDisc + refDisc,
                tax: Number(o.total_tax_amount || 0),
                delivery_charge: Number(o.delivery_charge || 0),
                additional_charge: Number(o.additional_charge || 0),
                extra_packaging: Number(o.extra_packaging_amount || 0),
                order_status: st,
            };
        });
        return {
            total: data.length,
            summary: { total: data.length, in_progress: inProgress, on_the_way: onTheWay, delivered, failed, refunded, canceled },
            modules,
            zones,
            stores: stores.slice(0, 150),
            customers: users.slice(0, 150),
            data,
        };
    }
};
exports.AdminTransactionsController = AdminTransactionsController;
__decorate([
    (0, common_1.Get)('disbursements'),
    __param(0, (0, common_1.Query)('for')),
    __param(1, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "disbursements", null);
__decorate([
    (0, common_1.Get)('account-transactions'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "accountTransactions", null);
__decorate([
    (0, common_1.Post)('account-transactions'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "createAccountTxn", null);
__decorate([
    (0, common_1.Get)('provide-dm-earnings'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "provideDmEarnings", null);
__decorate([
    (0, common_1.Post)('provide-dm-earnings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "createProvideDmEarning", null);
__decorate([
    (0, common_1.Get)('withdraw-methods'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "withdrawMethods", null);
__decorate([
    (0, common_1.Post)('withdraw-methods'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "createWithdrawMethod", null);
__decorate([
    (0, common_1.Put)('withdraw-methods/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('is_active')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "toggleWithdrawMethod", null);
__decorate([
    (0, common_1.Delete)('withdraw-methods/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "deleteWithdrawMethod", null);
__decorate([
    (0, common_1.Get)('report/day-wise'),
    __param(0, (0, common_1.Query)('module_id')),
    __param(1, (0, common_1.Query)('zone_id')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "dayWiseReport", null);
__decorate([
    (0, common_1.Get)('report/item-wise'),
    __param(0, (0, common_1.Query)('module_id')),
    __param(1, (0, common_1.Query)('store_id')),
    __param(2, (0, common_1.Query)('category_id')),
    __param(3, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "itemWiseReport", null);
__decorate([
    (0, common_1.Get)('report/store-wise'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "storeWiseReport", null);
__decorate([
    (0, common_1.Get)('report/expense'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "expenseReport", null);
__decorate([
    (0, common_1.Get)('report/disbursement'),
    __param(0, (0, common_1.Query)('tab')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "disbursementReport", null);
__decorate([
    (0, common_1.Get)('report/order'),
    __param(0, (0, common_1.Query)('module_id')),
    __param(1, (0, common_1.Query)('zone_id')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminTransactionsController.prototype, "orderReport", null);
exports.AdminTransactionsController = AdminTransactionsController = __decorate([
    (0, common_1.Controller)('admin/transactions'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AdminTransactionsController);
//# sourceMappingURL=admin-transactions.controller.js.map