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
exports.VendorController = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const bcrypt = __importStar(require("bcryptjs"));
const prisma_service_1 = require("../prisma/prisma.service");
let VendorController = class VendorController {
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
    async getVendorFromHeader(authHeader) {
        const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
        if (!token)
            throw new common_1.UnauthorizedException('Missing vendor token');
        try {
            const payload = await this.jwtService.verifyAsync(token, {
                secret: this.configService.get('JWT_SECRET'),
            });
            if (payload.role !== 'vendor' && payload.role !== 'vendor_employee') {
                throw new common_1.UnauthorizedException('Invalid vendor token');
            }
            const vendor = await this.prisma.vendors.findUnique({ where: { id: BigInt(payload.sub) } });
            if (!vendor)
                throw new common_1.UnauthorizedException('Vendor not found');
            const store = payload.store_id
                ? await this.prisma.stores.findUnique({ where: { id: BigInt(payload.store_id) } })
                : await this.prisma.stores.findFirst({ where: { vendor_id: vendor.id } });
            let employee = null;
            let permissions = ['*'];
            let roleName = 'Store Owner';
            if (payload.role === 'vendor_employee' && payload.employee_id) {
                employee = await this.prisma.vendor_employees.findUnique({ where: { id: BigInt(payload.employee_id) } });
                if (!employee)
                    throw new common_1.UnauthorizedException('Employee not found');
                const empRole = await this.prisma.employee_roles.findUnique({ where: { id: employee.employee_role_id } });
                roleName = empRole?.name || 'Employee';
                permissions = [];
                if (empRole?.modules) {
                    try {
                        const parsed = JSON.parse(empRole.modules);
                        if (Array.isArray(parsed))
                            permissions = parsed.map((x) => String(x));
                    }
                    catch {
                        permissions = [];
                    }
                }
            }
            return { vendor, store, employee, is_employee: payload.role === 'vendor_employee', role_name: roleName, permissions };
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or expired vendor token');
        }
    }
    async handleLogin(body) {
        const vendor = await this.prisma.vendors.findFirst({
            where: { email: { equals: (body.email || '').trim(), mode: 'insensitive' } },
        });
        if (!vendor || !(await this.compareLaravelPassword(body.password || '', vendor.password))) {
            throw new common_1.UnauthorizedException('Credentials does not match.');
        }
        const store = await this.prisma.stores.findFirst({ where: { vendor_id: vendor.id } });
        const token = await this.jwtService.signAsync({ sub: String(vendor.id), email: vendor.email, role: 'vendor', store_id: store ? Number(store.id) : null }, { secret: this.configService.get('JWT_SECRET'), expiresIn: '7d' });
        return {
            token,
            accessToken: token,
            vendor: {
                id: Number(vendor.id),
                f_name: vendor.f_name,
                l_name: vendor.l_name,
                email: vendor.email,
                phone: vendor.phone,
                store_id: store ? Number(store.id) : null,
                store_name: store?.name || null,
                is_employee: false,
                role_name: 'Store Owner',
                permissions: ['*'],
            },
        };
    }
    async loginVendorEmployee(body) {
        const emp = await this.prisma.vendor_employees.findFirst({
            where: { email: { equals: (body.email || '').trim(), mode: 'insensitive' } },
        });
        if (!emp || emp.status !== 1 || !(await this.compareLaravelPassword(body.password || '', emp.password))) {
            throw new common_1.UnauthorizedException('Credentials does not match.');
        }
        const [store, empRole] = await Promise.all([
            this.prisma.stores.findUnique({ where: { id: emp.store_id } }),
            this.prisma.employee_roles.findUnique({ where: { id: emp.employee_role_id } }),
        ]);
        let permissions = [];
        if (empRole?.modules) {
            try {
                const parsed = JSON.parse(empRole.modules);
                if (Array.isArray(parsed))
                    permissions = parsed.map((x) => String(x));
            }
            catch {
                permissions = [];
            }
        }
        const token = await this.jwtService.signAsync({
            sub: String(emp.vendor_id),
            employee_id: String(emp.id),
            email: emp.email,
            role: 'vendor_employee',
            store_id: Number(emp.store_id),
            role_id: Number(emp.employee_role_id),
            permissions,
        }, { secret: this.configService.get('JWT_SECRET'), expiresIn: '7d' });
        return {
            token,
            accessToken: token,
            vendor: {
                id: Number(emp.id),
                employee_id: Number(emp.id),
                vendor_id: Number(emp.vendor_id),
                f_name: emp.f_name,
                l_name: emp.l_name,
                email: emp.email,
                phone: emp.phone,
                store_id: Number(emp.store_id),
                store_name: store?.name || null,
                is_employee: true,
                role_name: empRole?.name || 'Employee',
                permissions,
            },
        };
    }
    async loginV1(body) {
        return this.handleLogin(body);
    }
    async loginPanel(body) {
        return this.handleLogin(body);
    }
    async dashboard(auth) {
        const { vendor, store, employee, is_employee, role_name, permissions } = await this.getVendorFromHeader(auth);
        const storeId = store?.id;
        const [allOrders, allItems, wallet, orderTxns, categories, units, brands,] = await Promise.all([
            storeId ? this.prisma.orders.findMany({ where: { store_id: storeId }, orderBy: { id: 'desc' }, take: 500 }) : Promise.resolve([]),
            storeId ? this.prisma.items.findMany({ where: { store_id: storeId }, orderBy: { order_count: 'desc' }, take: 200 }) : Promise.resolve([]),
            this.prisma.store_wallets.findFirst({ where: { vendor_id: vendor.id } }),
            this.prisma.order_transactions.findMany({ where: { vendor_id: vendor.id }, orderBy: { id: 'desc' }, take: 500 }),
            store ? this.prisma.categories.findMany({ where: { module_id: store.module_id }, orderBy: { id: 'desc' } }) : Promise.resolve([]),
            this.prisma.units.findMany({ orderBy: { id: 'asc' } }),
            this.prisma.brands.findMany({ orderBy: { id: 'asc' } }),
        ]);
        const monthlyEarning = Array(12).fill(0);
        const monthlyCommission = Array(12).fill(0);
        for (const tx of orderTxns) {
            const m = tx.created_at ? new Date(tx.created_at).getMonth() : 0;
            monthlyEarning[m] += Number(tx.store_amount || 0);
            monthlyCommission[m] += Number(tx.admin_commission || 0);
        }
        const totalCommission = orderTxns.reduce((s, t) => s + Number(t.admin_commission || 0), 0);
        const topSelling = allItems.slice(0, 6);
        const topRated = allItems
            .filter((i) => Number(i.avg_rating || 0) > 0)
            .sort((a, b) => Number(b.avg_rating || 0) - Number(a.avg_rating || 0))
            .slice(0, 6);
        const activeAccount = is_employee && employee ? employee : vendor;
        return {
            vendor: {
                id: Number(activeAccount.id),
                f_name: activeAccount.f_name,
                l_name: activeAccount.l_name,
                email: activeAccount.email,
                phone: activeAccount.phone,
                image: activeAccount.image,
                is_employee,
                role_name,
                permissions,
            },
            store,
            stats: {
                total_items: allItems.length,
                total_orders: allOrders.length,
                confirmed: allOrders.filter((o) => o.order_status === 'confirmed' || o.order_status === 'accepted').length,
                processing: allOrders.filter((o) => o.order_status === 'processing').length,
                handover: allOrders.filter((o) => o.order_status === 'handover').length,
                item_on_the_way: allOrders.filter((o) => o.order_status === 'picked_up' || o.order_status === 'item_on_the_way').length,
                delivered: allOrders.filter((o) => o.order_status === 'delivered').length,
                refunded: allOrders.filter((o) => o.order_status === 'refunded').length,
                scheduled: allOrders.filter((o) => o.scheduled === 1).length,
                pending_orders: allOrders.filter((o) => o.order_status === 'pending').length,
                canceled: allOrders.filter((o) => o.order_status === 'canceled').length,
                total_earning: Math.round(Number(wallet?.total_earning ?? 0)),
                commission_given: Math.round(totalCommission),
                total_withdrawn: Math.round(Number(wallet?.total_withdrawn ?? 0)),
                pending_withdraw: Math.round(Number(wallet?.pending_withdraw ?? 0)),
                collected_cash: Math.round(Number(wallet?.collected_cash ?? 0)),
            },
            yearly: {
                earning: monthlyEarning.map((v) => Math.round(v)),
                commission: monthlyCommission.map((v) => Math.round(v)),
            },
            top_selling: topSelling,
            top_rated: topRated,
            categories,
            units,
            brands,
        };
    }
    async productGallery(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        const where = {};
        if (store)
            where.module_id = store.module_id;
        if (search)
            where.name = { contains: search, mode: 'insensitive' };
        const [items, cats, units] = await Promise.all([
            this.prisma.items.findMany({ where, orderBy: { id: 'desc' }, take: 80 }),
            this.prisma.categories.findMany({ select: { id: true, name: true, parent_id: true } }),
            this.prisma.units.findMany({ select: { id: true, unit: true } }),
        ]);
        const catMap = new Map(cats.map((c) => [String(c.id), c]));
        const unitMap = new Map(units.map((u) => [String(u.id), u.unit]));
        const data = items.map((it) => {
            const cat = it.category_id ? catMap.get(String(it.category_id)) : null;
            const parentCat = cat && cat.parent_id ? catMap.get(String(cat.parent_id)) : null;
            return {
                ...it,
                category_name: parentCat ? parentCat.name : (cat?.name || '-'),
                sub_category_name: parentCat ? (cat?.name || '-') : '-',
                unit_name: it.unit_id ? unitMap.get(String(it.unit_id)) || 'PCS' : 'PCS',
            };
        });
        return { total: data.length, data };
    }
    async listCategories(auth, position = '0', search) {
        const { store } = await this.getVendorFromHeader(auth);
        const where = { position: Number(position) || 0 };
        if (store)
            where.module_id = store.module_id;
        if (search)
            where.name = { contains: search, mode: 'insensitive' };
        const data = await this.prisma.categories.findMany({ where, orderBy: { id: 'desc' }, take: 200 });
        return { total: data.length, data };
    }
    async placePosOrder(auth, body) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.BadRequestException('Store not found');
        const now = new Date();
        const order = await this.prisma.orders.create({
            data: {
                user_id: body.user_id ? BigInt(body.user_id) : null,
                store_id: store.id,
                module_id: store.module_id,
                zone_id: store.zone_id,
                order_amount: Number(body.total || 0),
                coupon_discount_amount: 0,
                payment_status: 'paid',
                order_status: 'delivered',
                total_tax_amount: Number(body.tax || 0),
                payment_method: body.payment_method || 'cash',
                order_type: 'pos',
                delivery_charge: Number(body.delivery_fee || 0),
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'POS Order placed successfully!', order };
    }
    async toggleItemStatus(auth, id, body) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        const data = { updated_at: new Date() };
        if (body.status !== undefined)
            data.status = Number(body.status);
        if (body.recommended !== undefined)
            data.recommended = Number(body.recommended);
        if (body.stock !== undefined)
            data.stock = Number(body.stock);
        await this.prisma.items.updateMany({ where: { id: BigInt(id), store_id: store.id }, data });
        return { message: 'Item updated' };
    }
    async listOrders(auth, status, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const where = { store_id: store.id };
        if (status === 'scheduled')
            where.scheduled = 1;
        else if (status === 'item_on_the_way')
            where.order_status = { in: ['picked_up', 'item_on_the_way'] };
        else if (status && status !== 'all')
            where.order_status = status;
        const rows = await this.prisma.orders.findMany({ where, take: 200, orderBy: { id: 'desc' } });
        const userIds = [...new Set(rows.map((o) => o.user_id).filter(Boolean))];
        const users = userIds.length
            ? await this.prisma.users.findMany({ where: { id: { in: userIds } }, select: { id: true, f_name: true, l_name: true, phone: true } })
            : [];
        const uMap = new Map(users.map((u) => [String(u.id), u]));
        let data = rows.map((o) => {
            const u = o.user_id ? uMap.get(String(o.user_id)) : null;
            return {
                ...o,
                customer_valid: !!u,
                customer_name: u ? `${u.f_name || ''} ${u.l_name || ''}`.trim() : null,
                customer_phone: u?.phone || null,
            };
        });
        if (search)
            data = data.filter((o) => String(o.id).includes(search.trim()));
        return { total: data.length, data };
    }
    async listFlashSales(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const storeItems = await this.prisma.items.findMany({ where: { store_id: store.id }, select: { id: true, name: true, stock: true, price: true } });
        const ids = storeItems.map((i) => i.id);
        if (!ids.length)
            return { total: 0, data: [] };
        const rows = await this.prisma.flash_sale_items.findMany({ where: { item_id: { in: ids } }, orderBy: { id: 'desc' } });
        const iMap = new Map(storeItems.map((i) => [String(i.id), i]));
        let data = rows.map((r) => {
            const it = iMap.get(String(r.item_id));
            return {
                ...r,
                product_name: it?.name || `Item #${r.item_id}`,
                current_stock: it?.stock ?? 0,
                sold_amount: Number(r.sold || 0) * Number(r.price || it?.price || 0),
            };
        });
        if (search)
            data = data.filter((r) => r.product_name.toLowerCase().includes(search.toLowerCase()));
        return { total: data.length, data };
    }
    async updateOrderStatus(auth, id, body) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        const updated = await this.prisma.orders.updateMany({
            where: { id: BigInt(id), store_id: store.id },
            data: { order_status: body.order_status, updated_at: new Date() },
        });
        if (!updated.count)
            throw new common_1.NotFoundException('Order not found');
        return { message: 'Order status updated' };
    }
    async listItems(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const where = {
            store_id: store.id,
            ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
        };
        const [rows, cats] = await Promise.all([
            this.prisma.items.findMany({ where, take: 200, orderBy: { id: 'desc' } }),
            this.prisma.categories.findMany({ select: { id: true, name: true } }),
        ]);
        const catMap = new Map(cats.map((c) => [String(c.id), c.name]));
        const data = rows.map((it) => ({
            ...it,
            category_name: it.category_id ? catMap.get(String(it.category_id)) || '-' : '-',
        }));
        return { total: data.length, data };
    }
    async createItem(auth, body) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.BadRequestException('No store linked to vendor');
        const now = new Date();
        const item = await this.prisma.items.create({
            data: {
                name: body.name,
                description: body.description || '',
                image: body.image || 'def.png',
                category_id: body.category_id ? BigInt(body.category_id) : null,
                store_id: store.id,
                module_id: store.module_id,
                price: Number(body.price || 0),
                discount: Number(body.discount || 0),
                stock: Number(body.stock ?? 100),
                status: 1,
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'Item created', item };
    }
    async deleteItem(auth, id) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        await this.prisma.items.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
        return { message: 'Item deleted' };
    }
    async getWallet(auth) {
        const { vendor } = await this.getVendorFromHeader(auth);
        const [wallet, withdraws] = await Promise.all([
            this.prisma.store_wallets.findFirst({ where: { vendor_id: vendor.id } }),
            this.prisma.withdraw_requests.findMany({
                where: { vendor_id: vendor.id },
                orderBy: { id: 'desc' },
                take: 50,
            }),
        ]);
        return { wallet, withdraw_requests: withdraws };
    }
    async requestWithdraw(auth, body) {
        const { vendor } = await this.getVendorFromHeader(auth);
        const now = new Date();
        const reqRow = await this.prisma.withdraw_requests.create({
            data: {
                vendor_id: vendor.id,
                amount: Number(body.amount || 0),
                transaction_note: body.transaction_note || 'Vendor withdraw request',
                approved: 0,
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'Withdraw request submitted', request: reqRow };
    }
    async listDeliverymen(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const where = { store_id: store.id };
        if (search) {
            where.OR = [
                { f_name: { contains: search, mode: 'insensitive' } },
                { l_name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
            ];
        }
        const data = await this.prisma.delivery_men.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
        return { total: data.length, data };
    }
    async createDeliveryman(auth, b) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.BadRequestException('Store not found');
        const hash = await bcrypt.hash(String(b.password || '12345678'), 10);
        const created = await this.prisma.delivery_men.create({
            data: {
                f_name: String(b.f_name || '').trim(),
                l_name: String(b.l_name || '').trim(),
                phone: String(b.phone || `${Date.now()}`.slice(-10)).trim(),
                email: b.email || null,
                identity_number: b.identity_number || null,
                identity_type: b.identity_type || 'passport',
                password: hash,
                store_id: store.id,
                zone_id: store.zone_id,
                type: 'restaurant_wise',
                status: 1,
                active: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Deliveryman added successfully!', data: created };
    }
    async deleteDeliveryman(auth, id) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        await this.prisma.delivery_men.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
        return { message: 'Deliveryman deleted' };
    }
    async listCampaigns(auth, type = 'basic', search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        if (type === 'item') {
            const where = { store_id: store.id };
            if (search)
                where.title = { contains: search, mode: 'insensitive' };
            const data = await this.prisma.item_campaigns.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
            return { total: data.length, data };
        }
        const where = { module_id: store.module_id };
        if (search)
            where.title = { contains: search, mode: 'insensitive' };
        const data = await this.prisma.campaigns.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
        return { total: data.length, data };
    }
    async listCoupons(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const where = { store_id: store.id };
        if (search) {
            where.OR = [
                { title: { contains: search, mode: 'insensitive' } },
                { code: { contains: search, mode: 'insensitive' } },
            ];
        }
        const data = await this.prisma.coupons.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
        return { total: data.length, data };
    }
    async createCoupon(auth, b) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.BadRequestException('Store not found');
        const created = await this.prisma.coupons.create({
            data: {
                title: String(b.title || '').trim(),
                code: String(b.code || Math.random().toString(36).slice(2, 10).toUpperCase()).trim(),
                coupon_type: b.coupon_type || 'default',
                start_date: b.start_date ? new Date(b.start_date) : new Date(),
                expire_date: b.expire_date ? new Date(b.expire_date) : new Date(Date.now() + 30 * 86400000),
                min_purchase: Number(b.min_purchase || 0),
                max_discount: Number(b.max_discount || 0),
                discount: Number(b.discount || 0),
                discount_type: b.discount_type || 'amount',
                limit: Number(b.limit || 1),
                store_id: store.id,
                module_id: store.module_id,
                created_by: 'store',
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Coupon created successfully!', data: created };
    }
    async deleteCoupon(auth, id) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        await this.prisma.coupons.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
        return { message: 'Coupon deleted' };
    }
    async listBanners(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const where = { created_by: 'store', data: String(store.id) };
        if (search)
            where.title = { contains: search, mode: 'insensitive' };
        const data = await this.prisma.banners.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
        return { total: data.length, data };
    }
    async createBanner(auth, b) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.BadRequestException('Store not found');
        const created = await this.prisma.banners.create({
            data: {
                title: String(b.title || '').trim(),
                type: 'store_wise',
                default_link: b.default_link || '',
                image: b.image || 'def.png',
                data: String(store.id),
                zone_id: store.zone_id ?? BigInt(4),
                module_id: store.module_id,
                created_by: 'store',
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Banner added successfully!', data: created };
    }
    async deleteBanner(auth, id) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        await this.prisma.banners.deleteMany({ where: { id: BigInt(id), data: String(store.id) } });
        return { message: 'Banner deleted' };
    }
    async listAdvertisements(auth, type = 'all') {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const where = { store_id: store.id };
        if (type === 'pending')
            where.status = 'pending';
        const data = await this.prisma.advertisements.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
        return { total: data.length, data };
    }
    async createAdvertisement(auth, b) {
        const { vendor, store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.BadRequestException('Store not found');
        const created = await this.prisma.advertisements.create({
            data: {
                store_id: store.id,
                module_id: store.module_id,
                add_type: b.add_type || 'store_promotion',
                title: String(b.title || '').trim(),
                description: String(b.description || '').trim(),
                start_date: b.start_date ? new Date(b.start_date) : new Date(),
                end_date: b.end_date ? new Date(b.end_date) : new Date(Date.now() + 10 * 86400000),
                status: 'pending',
                is_rating_active: b.is_rating_active ? 1 : 0,
                is_review_active: b.is_review_active ? 1 : 0,
                created_by_id: vendor.id,
                created_by_type: 'App\\Models\\Vendor',
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Advertisement submitted for approval!', data: created };
    }
    async updateStoreConfig(auth, b) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        const data = { updated_at: new Date() };
        const intFields = ['active', 'schedule_order', 'delivery', 'take_away', 'free_delivery'];
        for (const f of intFields) {
            if (b[f] !== undefined)
                data[f] = Number(b[f]);
        }
        if (b.minimum_order !== undefined)
            data.minimum_order = Number(b.minimum_order);
        if (b.minimum_shipping_charge !== undefined)
            data.minimum_shipping_charge = Number(b.minimum_shipping_charge);
        if (b.per_km_shipping_charge !== undefined)
            data.per_km_shipping_charge = Number(b.per_km_shipping_charge);
        if (b.maximum_shipping_charge !== undefined)
            data.maximum_shipping_charge = Number(b.maximum_shipping_charge);
        if (b.delivery_time !== undefined)
            data.delivery_time = String(b.delivery_time);
        if (b.gst !== undefined)
            data.gst = String(b.gst);
        if (b.meta_title !== undefined)
            data.meta_title = String(b.meta_title);
        if (b.meta_description !== undefined)
            data.meta_description = String(b.meta_description);
        const updated = await this.prisma.stores.update({ where: { id: store.id }, data });
        return { message: 'Store configuration updated!', data: updated };
    }
    async updateAnnouncement(auth, b) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        const updated = await this.prisma.stores.update({
            where: { id: store.id },
            data: {
                announcement: b.announcement ? 1 : 0,
                announcement_message: String(b.announcement_message || ''),
                updated_at: new Date(),
            },
        });
        return { message: 'Announcement updated!', data: updated };
    }
    async getBusinessPlan(auth) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { data: null };
        const [sub, txns] = await Promise.all([
            this.prisma.store_subscriptions.findFirst({ where: { store_id: store.id }, orderBy: { id: 'desc' } }),
            this.prisma.subscription_transactions.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take: 50 }),
        ]);
        const pkgId = sub?.package_id ?? store.package_id;
        const pkg = pkgId ? await this.prisma.subscription_packages.findUnique({ where: { id: pkgId } }) : null;
        const totalBill = txns.reduce((s, t) => s + Number(t.paid_amount || 0), 0);
        const isExpired = sub?.expiry_date ? new Date(sub.expiry_date) < new Date() : false;
        return {
            data: {
                store_name: store.name,
                model: store.store_business_model,
                is_active: !isExpired && store.store_business_model === 'subscription',
                package_name: pkg?.package_name || 'Standard Plan',
                price: Number(pkg?.price ?? 0),
                validity: sub?.validity ?? pkg?.validity ?? 0,
                expiry_date: sub?.expiry_date || null,
                total_bill: Math.round(totalBill),
                uses_count: sub?.total_package_renewed ?? txns.length ?? 0,
                max_order: sub?.max_order || pkg?.max_order || 'unlimited',
                max_product: sub?.max_product || pkg?.max_product || 'unlimited',
                transactions: txns,
            },
        };
    }
    async listReviews(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const items = await this.prisma.items.findMany({ where: { store_id: store.id }, select: { id: true, name: true } });
        const ids = items.map((i) => i.id);
        if (!ids.length)
            return { total: 0, data: [] };
        const rows = await this.prisma.reviews.findMany({ where: { item_id: { in: ids } }, orderBy: { id: 'desc' }, take: 100 });
        const map = new Map(items.map((i) => [String(i.id), i.name]));
        let data = rows.map((r) => ({ ...r, item_name: map.get(String(r.item_id)) || `Item #${r.item_id}` }));
        if (search)
            data = data.filter((r) => r.item_name.toLowerCase().includes(search.toLowerCase()));
        return { total: data.length, data };
    }
    async listExpenses(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const rows = await this.prisma.expenses.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take: 200 });
        const userIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
        const users = userIds.length
            ? await this.prisma.users.findMany({ where: { id: { in: userIds } }, select: { id: true, f_name: true, l_name: true } })
            : [];
        const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        let data = rows.map((e) => ({
            ...e,
            amount: Number(e.amount || 0),
            customer_name: e.user_id ? uMap.get(String(e.user_id)) || null : null,
        }));
        if (search)
            data = data.filter((e) => String(e.order_id || '').includes(search));
        return { total: data.length, data };
    }
    async listDisbursements(auth) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, summary: { pending: 0, completed: 0, canceled: 0 }, data: [] };
        const rows = await this.prisma.disbursement_details.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take: 100 });
        const pending = rows.filter((r) => r.status === 'pending').reduce((s, r) => s + Number(r.disbursement_amount || 0), 0);
        const completed = rows.filter((r) => r.status === 'completed').reduce((s, r) => s + Number(r.disbursement_amount || 0), 0);
        const canceled = rows.filter((r) => r.status === 'canceled').reduce((s, r) => s + Number(r.disbursement_amount || 0), 0);
        return { total: rows.length, summary: { pending, completed, canceled }, data: rows };
    }
    async listEmpRoles(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, data: [] };
        const where = { store_id: store.id };
        if (search)
            where.name = { contains: search, mode: 'insensitive' };
        const data = await this.prisma.employee_roles.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
        return { total: data.length, data };
    }
    async createEmpRole(auth, b) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.BadRequestException('Store not found');
        const created = await this.prisma.employee_roles.create({
            data: {
                name: String(b.name || '').trim(),
                modules: JSON.stringify(Array.isArray(b.modules) ? b.modules : []),
                store_id: store.id,
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Role created!', data: created };
    }
    async deleteEmpRole(auth, id) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        await this.prisma.employee_roles.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
        return { message: 'Role deleted' };
    }
    async listVendorEmployees(auth, search) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            return { total: 0, roles: [], data: [] };
        const where = { store_id: store.id };
        if (search) {
            where.OR = [
                { f_name: { contains: search, mode: 'insensitive' } },
                { l_name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
            ];
        }
        const [emps, roles] = await Promise.all([
            this.prisma.vendor_employees.findMany({ where, orderBy: { id: 'desc' }, take: 100 }),
            this.prisma.employee_roles.findMany({ where: { store_id: store.id } }),
        ]);
        const rMap = new Map(roles.map((r) => [String(r.id), r.name]));
        const data = emps.map((e) => ({ ...e, role_name: rMap.get(String(e.employee_role_id)) || 'Employee' }));
        return { total: data.length, roles, data };
    }
    async createVendorEmployee(auth, b) {
        const { vendor, store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.BadRequestException('Store not found');
        const hash = await bcrypt.hash(String(b.password || '12345678'), 10);
        const created = await this.prisma.vendor_employees.create({
            data: {
                f_name: String(b.f_name || '').trim(),
                l_name: String(b.l_name || '').trim(),
                phone: String(b.phone || '').trim(),
                email: String(b.email || '').trim().toLowerCase(),
                employee_role_id: BigInt(b.employee_role_id || 1),
                vendor_id: vendor.id,
                store_id: store.id,
                password: hash,
                status: 1,
                created_at: new Date(),
                updated_at: new Date(),
            },
        });
        return { message: 'Employee added successfully!', data: created };
    }
    async deleteVendorEmployee(auth, id) {
        const { store } = await this.getVendorFromHeader(auth);
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        await this.prisma.vendor_employees.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
        return { message: 'Employee deleted' };
    }
    async updateProfile(auth, b) {
        const { vendor } = await this.getVendorFromHeader(auth);
        const updated = await this.prisma.vendors.update({
            where: { id: vendor.id },
            data: {
                f_name: b.f_name !== undefined ? String(b.f_name).trim() : vendor.f_name,
                l_name: b.l_name !== undefined ? String(b.l_name).trim() : vendor.l_name,
                phone: b.phone !== undefined ? String(b.phone).trim() : vendor.phone,
                email: b.email !== undefined ? String(b.email).trim() : vendor.email,
                updated_at: new Date(),
            },
        });
        return { message: 'Profile updated successfully!', vendor: updated };
    }
    async updatePassword(auth, b) {
        const { vendor } = await this.getVendorFromHeader(auth);
        if (!b.password || String(b.password).length < 6) {
            throw new common_1.BadRequestException('Password must be at least 6 characters');
        }
        if (b.password !== b.confirm_password) {
            throw new common_1.BadRequestException('Password and confirm password do not match');
        }
        const hash = await bcrypt.hash(String(b.password), 10);
        await this.prisma.vendors.update({
            where: { id: vendor.id },
            data: { password: hash, updated_at: new Date() },
        });
        return { message: 'Password updated successfully!' };
    }
};
exports.VendorController = VendorController;
__decorate([
    (0, common_1.Post)('vendor/auth/employee-login'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "loginVendorEmployee", null);
__decorate([
    (0, common_1.Post)('v1/auth/vendor/login'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "loginV1", null);
__decorate([
    (0, common_1.Post)('vendor/auth/login'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "loginPanel", null);
__decorate([
    (0, common_1.Get)('vendor/dashboard'),
    __param(0, (0, common_1.Headers)('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "dashboard", null);
__decorate([
    (0, common_1.Get)('vendor/gallery'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "productGallery", null);
__decorate([
    (0, common_1.Get)('vendor/categories'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('position')),
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listCategories", null);
__decorate([
    (0, common_1.Post)('vendor/pos/order'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "placePosOrder", null);
__decorate([
    (0, common_1.Put)('vendor/items/:id/status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "toggleItemStatus", null);
__decorate([
    (0, common_1.Get)('vendor/orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('status')),
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listOrders", null);
__decorate([
    (0, common_1.Get)('vendor/flash-sales'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listFlashSales", null);
__decorate([
    (0, common_1.Put)('vendor/orders/:id/status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "updateOrderStatus", null);
__decorate([
    (0, common_1.Get)('vendor/items'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listItems", null);
__decorate([
    (0, common_1.Post)('vendor/items'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "createItem", null);
__decorate([
    (0, common_1.Delete)('vendor/items/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "deleteItem", null);
__decorate([
    (0, common_1.Get)('vendor/wallet'),
    __param(0, (0, common_1.Headers)('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "getWallet", null);
__decorate([
    (0, common_1.Post)('vendor/withdraw-requests'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "requestWithdraw", null);
__decorate([
    (0, common_1.Get)('vendor/deliverymen'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listDeliverymen", null);
__decorate([
    (0, common_1.Post)('vendor/deliverymen'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "createDeliveryman", null);
__decorate([
    (0, common_1.Delete)('vendor/deliverymen/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "deleteDeliveryman", null);
__decorate([
    (0, common_1.Get)('vendor/campaigns'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('type')),
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listCampaigns", null);
__decorate([
    (0, common_1.Get)('vendor/coupons'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listCoupons", null);
__decorate([
    (0, common_1.Post)('vendor/coupons'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "createCoupon", null);
__decorate([
    (0, common_1.Delete)('vendor/coupons/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "deleteCoupon", null);
__decorate([
    (0, common_1.Get)('vendor/banners'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listBanners", null);
__decorate([
    (0, common_1.Post)('vendor/banners'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "createBanner", null);
__decorate([
    (0, common_1.Delete)('vendor/banners/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "deleteBanner", null);
__decorate([
    (0, common_1.Get)('vendor/advertisements'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listAdvertisements", null);
__decorate([
    (0, common_1.Post)('vendor/advertisements'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "createAdvertisement", null);
__decorate([
    (0, common_1.Put)('vendor/store-config'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "updateStoreConfig", null);
__decorate([
    (0, common_1.Put)('vendor/announcement'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "updateAnnouncement", null);
__decorate([
    (0, common_1.Get)('vendor/business-plan'),
    __param(0, (0, common_1.Headers)('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "getBusinessPlan", null);
__decorate([
    (0, common_1.Get)('vendor/reviews'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listReviews", null);
__decorate([
    (0, common_1.Get)('vendor/expenses'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listExpenses", null);
__decorate([
    (0, common_1.Get)('vendor/disbursements'),
    __param(0, (0, common_1.Headers)('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listDisbursements", null);
__decorate([
    (0, common_1.Get)('vendor/employee-roles'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listEmpRoles", null);
__decorate([
    (0, common_1.Post)('vendor/employee-roles'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "createEmpRole", null);
__decorate([
    (0, common_1.Delete)('vendor/employee-roles/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "deleteEmpRole", null);
__decorate([
    (0, common_1.Get)('vendor/employees'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "listVendorEmployees", null);
__decorate([
    (0, common_1.Post)('vendor/employees'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "createVendorEmployee", null);
__decorate([
    (0, common_1.Delete)('vendor/employees/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "deleteVendorEmployee", null);
__decorate([
    (0, common_1.Put)('vendor/profile'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "updateProfile", null);
__decorate([
    (0, common_1.Put)('vendor/profile/password'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "updatePassword", null);
exports.VendorController = VendorController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        config_1.ConfigService])
], VendorController);
//# sourceMappingURL=vendor.controller.js.map