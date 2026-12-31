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
exports.CartV1Controller = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../../prisma/prisma.service");
const user_access_token_service_1 = require("../../../user/auth/V1/token/user-access-token.service");
const user_auth_guard_1 = require("../../../user/auth/V1/user-auth.guard");
const api_v1_helpers_1 = require("../common/api-v1.helpers");
let CartV1Controller = class CartV1Controller {
    prisma;
    tokenService;
    constructor(prisma, tokenService) {
        this.prisma = prisma;
        this.tokenService = tokenService;
    }
    async formatCartRows(carts) {
        if (!carts.length)
            return [];
        const itemIds = [...new Set(carts.filter((c) => c.item_type !== 'App\\Models\\ItemCampaign').map((c) => c.item_id))];
        const campIds = [...new Set(carts.filter((c) => c.item_type === 'App\\Models\\ItemCampaign').map((c) => c.item_id))];
        const [items, camps] = await Promise.all([
            itemIds.length ? this.prisma.items.findMany({ where: { id: { in: itemIds } } }) : Promise.resolve([]),
            campIds.length ? this.prisma.item_campaigns.findMany({ where: { id: { in: campIds } } }) : Promise.resolve([]),
        ]);
        const itemMap = new Map(items.map((it) => [String(it.id), (0, api_v1_helpers_1.formatItemForApi)(it)]));
        const campMap = new Map(camps.map((c) => [String(c.id), c]));
        return carts.map((c) => ({
            ...c,
            price: Number(c.price || 0),
            variation: (0, api_v1_helpers_1.parseJson)(c.variation, []),
            add_on_ids: (0, api_v1_helpers_1.parseJson)(c.add_on_ids, []),
            add_on_qtys: (0, api_v1_helpers_1.parseJson)(c.add_on_qtys, []),
            item: c.item_type === 'App\\Models\\ItemCampaign'
                ? campMap.get(String(c.item_id)) || null
                : itemMap.get(String(c.item_id)) || null,
        }));
    }
    async getCarts(req, guestId, moduleHeader, res) {
        const authUserId = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!authUserId && !guestId) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('guest_id', 'The guest id field is required.'));
        }
        const uid = authUserId ?? BigInt(guestId);
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const rawCarts = await this.prisma.carts.findMany({
            where: {
                user_id: uid,
                ...(authUserId ? { is_guest: 0 } : { is_guest: { in: [0, 1] } }),
                ...(moduleId ? { module_id: moduleId } : {}),
            },
            orderBy: { id: 'asc' },
        });
        const itemIds = [...new Set(rawCarts.map((c) => c.item_id))];
        const items = itemIds.length ? await this.prisma.items.findMany({ where: { id: { in: itemIds } } }) : [];
        const itemMap = new Map(items.map((it) => [String(it.id), it]));
        const grouped = new Map();
        for (const c of rawCarts) {
            const k = String(c.item_id);
            if (!grouped.has(k))
                grouped.set(k, []);
            grouped.get(k).push(c);
        }
        const removed_items = [];
        const adjusted_items = [];
        const surviving = [];
        for (const [, group] of grouped.entries()) {
            const first = { ...group[0] };
            const totalRequested = group.reduce((s, r) => s + Number(r.quantity || 0), 0);
            const item = itemMap.get(String(first.item_id));
            if (!item || item.status === 0) {
                await this.prisma.carts.deleteMany({ where: { id: { in: group.map((g) => g.id) } } });
                removed_items.push({
                    item_id: Number(first.item_id),
                    name: item?.name || 'Unavailable Item',
                    reason: 'Item is currently unavailable.',
                });
                continue;
            }
            const availableStock = Number(item.stock ?? 0);
            if (availableStock <= 0) {
                await this.prisma.carts.deleteMany({ where: { id: { in: group.map((g) => g.id) } } });
                removed_items.push({
                    item_id: Number(item.id),
                    name: item.name,
                    reason: `${item.name} is out of stock and removed from your cart.`,
                });
                continue;
            }
            if (totalRequested > availableStock) {
                first.quantity = availableStock;
                await this.prisma.carts.update({ where: { id: first.id }, data: { quantity: availableStock } });
                const otherIds = group.slice(1).map((g) => g.id);
                if (otherIds.length)
                    await this.prisma.carts.deleteMany({ where: { id: { in: otherIds } } });
                adjusted_items.push({
                    item_id: Number(item.id),
                    name: item.name,
                    requested_quantity: totalRequested,
                    available_stock: availableStock,
                    message: `Only ${availableStock} ${availableStock > 1 ? 'items are' : 'item is'} remaining in stock for ${item.name}.`,
                });
            }
            else {
                first.quantity = totalRequested;
            }
            surviving.push(first);
        }
        const carts = await this.formatCartRows(surviving);
        return res.status(200).json({ carts, removed_items, adjusted_items });
    }
    async addToCart(req, body, moduleHeader, res) {
        const authUserId = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!authUserId && !body?.guest_id) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('guest_id', 'The guest id field is required.'));
        }
        if (!body?.item_id || body?.price === undefined || !body?.quantity || Number(body.quantity) < 1) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'item_id, price, and quantity (>= 1) are required.'));
        }
        const uid = authUserId ?? BigInt(body.guest_id);
        const isGuest = authUserId ? 0 : 1;
        const model = body.model === 'ItemCampaign' ? 'ItemCampaign' : 'Item';
        const modelType = model === 'Item' ? 'App\\Models\\Item' : 'App\\Models\\ItemCampaign';
        const item = model === 'Item'
            ? await this.prisma.items.findUnique({ where: { id: BigInt(body.item_id) } })
            : await this.prisma.item_campaigns.findUnique({ where: { id: BigInt(body.item_id) } });
        if (!item) {
            return res.status(404).json((0, api_v1_helpers_1.apiError)('item', 'Product unavailable'));
        }
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader) ?? BigInt(body.module_id || item.module_id || 2);
        const variationStr = body.variation !== undefined
            ? typeof body.variation === 'string'
                ? body.variation
                : JSON.stringify(body.variation)
            : '[]';
        const addOnIdsStr = body.add_on_ids !== undefined
            ? typeof body.add_on_ids === 'string'
                ? body.add_on_ids
                : JSON.stringify(body.add_on_ids)
            : '[]';
        const addOnQtysStr = body.add_on_qtys !== undefined
            ? typeof body.add_on_qtys === 'string'
                ? body.add_on_qtys
                : JSON.stringify(body.add_on_qtys)
            : '[]';
        const existing = await this.prisma.carts.findFirst({
            where: {
                item_id: BigInt(body.item_id),
                item_type: modelType,
                user_id: uid,
                is_guest: isGuest,
                module_id: moduleId,
            },
        });
        const now = new Date();
        if (existing) {
            const newQty = Number(existing.quantity) + Number(body.quantity);
            if (item.maximum_cart_quantity && newQty > item.maximum_cart_quantity) {
                return res.status(403).json((0, api_v1_helpers_1.apiError)('cart_item_limit', 'Maximum cart quantity exceeded'));
            }
            await this.prisma.carts.update({
                where: { id: existing.id },
                data: {
                    quantity: newQty,
                    price: Number(body.price),
                    variation: variationStr,
                    add_on_ids: addOnIdsStr,
                    add_on_qtys: addOnQtysStr,
                    updated_at: now,
                },
            });
        }
        else {
            if (item.maximum_cart_quantity && Number(body.quantity) > item.maximum_cart_quantity) {
                return res.status(403).json((0, api_v1_helpers_1.apiError)('cart_item_limit', 'Maximum cart quantity exceeded'));
            }
            await this.prisma.carts.create({
                data: {
                    user_id: uid,
                    module_id: moduleId,
                    item_id: BigInt(body.item_id),
                    is_guest: isGuest,
                    item_type: modelType,
                    price: Number(body.price),
                    quantity: Number(body.quantity),
                    variation: variationStr,
                    add_on_ids: addOnIdsStr,
                    add_on_qtys: addOnQtysStr,
                    created_at: now,
                    updated_at: now,
                },
            });
        }
        const fresh = await this.prisma.carts.findMany({
            where: { user_id: uid, is_guest: isGuest, module_id: moduleId },
        });
        return res.status(200).json(await this.formatCartRows(fresh));
    }
    async updateCart(req, body, moduleHeader, res) {
        const authUserId = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!body?.cart_id || (!authUserId && !body?.guest_id) || body?.price === undefined || !body?.quantity) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'cart_id, price, and quantity are required.'));
        }
        const uid = authUserId ?? BigInt(body.guest_id);
        const isGuest = authUserId ? 0 : 1;
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const cart = await this.prisma.carts.findUnique({ where: { id: BigInt(body.cart_id) } });
        if (!cart)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('cart_not_found', 'Not found'));
        await this.prisma.carts.update({
            where: { id: cart.id },
            data: {
                quantity: Number(body.quantity),
                price: Number(body.price),
                ...(body.variation !== undefined
                    ? { variation: typeof body.variation === 'string' ? body.variation : JSON.stringify(body.variation) }
                    : {}),
                ...(body.add_on_ids !== undefined
                    ? { add_on_ids: typeof body.add_on_ids === 'string' ? body.add_on_ids : JSON.stringify(body.add_on_ids) }
                    : {}),
                ...(body.add_on_qtys !== undefined
                    ? { add_on_qtys: typeof body.add_on_qtys === 'string' ? body.add_on_qtys : JSON.stringify(body.add_on_qtys) }
                    : {}),
                updated_at: new Date(),
            },
        });
        const fresh = await this.prisma.carts.findMany({
            where: { user_id: uid, is_guest: isGuest, ...(moduleId ? { module_id: moduleId } : {}) },
        });
        return res.status(200).json(await this.formatCartRows(fresh));
    }
    async removeCartItem(req, cartId, guestId, moduleHeader, res) {
        const authUserId = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!cartId)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('cart_id', 'The cart id field is required.'));
        await this.prisma.carts.deleteMany({ where: { id: BigInt(cartId) } });
        const uid = authUserId ?? (guestId ? BigInt(guestId) : null);
        if (!uid)
            return res.status(200).json([]);
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const fresh = await this.prisma.carts.findMany({
            where: { user_id: uid, is_guest: authUserId ? 0 : 1, ...(moduleId ? { module_id: moduleId } : {}) },
        });
        return res.status(200).json(await this.formatCartRows(fresh));
    }
    async clearCart(req, guestId, moduleHeader, res) {
        const authUserId = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!authUserId && !guestId) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('guest_id', 'The guest id field is required.'));
        }
        const uid = authUserId ?? BigInt(guestId);
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        await this.prisma.carts.deleteMany({
            where: {
                user_id: uid,
                is_guest: authUserId ? 0 : 1,
                ...(moduleId ? { module_id: moduleId } : {}),
            },
        });
        return res.status(200).json([]);
    }
    async getWishlist(req, zoneHeader, moduleHeader, latHeader, lngHeader, res) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required!'));
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const lat = latHeader ? Number(latHeader) : undefined;
        const lng = lngHeader ? Number(lngHeader) : undefined;
        const list = await this.prisma.wishlists.findMany({
            where: { user_id: BigInt(req.user.sub) },
            orderBy: { id: 'desc' },
        });
        const itemIds = list.map((w) => w.item_id).filter((x) => x !== null);
        const storeIds = list.map((w) => w.store_id).filter((x) => x !== null);
        const [items, stores] = await Promise.all([
            itemIds.length
                ? this.prisma.items.findMany({
                    where: { id: { in: itemIds }, ...(moduleId ? { module_id: moduleId } : {}) },
                })
                : Promise.resolve([]),
            storeIds.length
                ? this.prisma.stores.findMany({
                    where: {
                        id: { in: storeIds },
                        zone_id: { in: zoneIds },
                        ...(moduleId ? { module_id: moduleId } : {}),
                    },
                })
                : Promise.resolve([]),
        ]);
        return res.status(200).json({
            item: items.map((it) => (0, api_v1_helpers_1.formatItemForApi)(it)),
            store: stores.map((st) => (0, api_v1_helpers_1.formatStoreForApi)(st, lat, lng)),
        });
    }
    async addWishlist(req, body, res) {
        if (!body?.item_id && !body?.store_id) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'item_id or store_id is required.'));
        }
        if (body.item_id && body.store_id) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('data', 'Can not add both item and store at same time'));
        }
        const existing = await this.prisma.wishlists.findFirst({
            where: {
                user_id: BigInt(req.user.sub),
                item_id: body.item_id ? BigInt(body.item_id) : null,
                store_id: body.store_id ? BigInt(body.store_id) : null,
            },
        });
        if (existing)
            return res.status(409).json({ message: 'Already in wishlist' });
        const now = new Date();
        await this.prisma.wishlists.create({
            data: {
                user_id: BigInt(req.user.sub),
                item_id: body.item_id ? BigInt(body.item_id) : null,
                store_id: body.store_id ? BigInt(body.store_id) : null,
                created_at: now,
                updated_at: now,
            },
        });
        return res.status(200).json({ message: 'Added successfully' });
    }
    async removeWishlist(req, itemId, storeId, res) {
        if (!itemId && !storeId) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'item_id or store_id is required.'));
        }
        const deleted = await this.prisma.wishlists.deleteMany({
            where: {
                user_id: BigInt(req.user.sub),
                ...(itemId ? { item_id: BigInt(itemId) } : {}),
                ...(storeId ? { store_id: BigInt(storeId) } : {}),
            },
        });
        if (deleted.count > 0)
            return res.status(200).json({ message: 'Successfully removed' });
        return res.status(404).json({ message: 'Not found' });
    }
    async walletTransactions(req, limit = '20', offset = '1', type) {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = { user_id: BigInt(req.user.sub) };
        if (type === 'order')
            where.transaction_type = { in: ['order_place', 'order_refund', 'partial_payment'] };
        else if (type === 'loyalty_point')
            where.transaction_type = 'loyalty_point';
        else if (type === 'add_fund')
            where.transaction_type = 'add_fund';
        else if (type === 'referrer')
            where.transaction_type = 'referrer';
        else if (type === 'CashBack')
            where.transaction_type = 'CashBack';
        const [total_size, data] = await Promise.all([
            this.prisma.wallet_transactions.count({ where }),
            this.prisma.wallet_transactions.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
        ]);
        return { total_size, limit: String(limit), offset: String(offset), data };
    }
    async loyaltyTransactions(req, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = { user_id: BigInt(req.user.sub) };
        const [total_size, data] = await Promise.all([
            this.prisma.loyalty_point_transactions.count({ where }),
            this.prisma.loyalty_point_transactions.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
        ]);
        return { total_size, limit: String(limit), offset: String(offset), data };
    }
    async customerNotifications(req, zoneHeader, res) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required!'));
        const since = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
        const [broadcasts, userNotifs] = await Promise.all([
            this.prisma.notifications.findMany({
                where: {
                    status: 1,
                    tergat: 'customer',
                    updated_at: { gte: since },
                    OR: [{ zone_id: null }, { zone_id: { in: zoneIds } }],
                },
                orderBy: { id: 'desc' },
            }),
            this.prisma.user_notifications.findMany({
                where: { user_id: BigInt(req.user.sub), updated_at: { gte: since } },
                orderBy: { id: 'desc' },
            }),
        ]);
        const formattedBroadcasts = broadcasts.map((n) => ({
            ...n,
            data: { title: n.title, description: n.description, image: n.image, type: 'general' },
        }));
        const formattedUser = userNotifs.map((u) => ({ ...u, data: (0, api_v1_helpers_1.parseJson)(u.data, {}) }));
        return res.status(200).json([...formattedBroadcasts, ...formattedUser]);
    }
    async fetchValidCoupons(zoneIds, moduleId, customerId) {
        const today = new Date();
        const coupons = await this.prisma.coupons.findMany({
            where: {
                status: 1,
                ...(moduleId ? { module_id: moduleId } : {}),
                start_date: { lte: today },
                expire_date: { gte: today },
            },
            orderBy: { id: 'desc' },
        });
        const out = [];
        for (const c of coupons) {
            const custArr = (0, api_v1_helpers_1.parseJson)(c.customer_id, ['all']).map(String);
            const custOk = custArr.includes('all') || (customerId && custArr.includes(String(customerId)));
            if (c.coupon_type === 'store_wise') {
                const sIds = (0, api_v1_helpers_1.parseJson)(c.data, []).map((x) => BigInt(x));
                const st = sIds.length
                    ? await this.prisma.stores.findFirst({
                        where: { id: { in: sIds }, status: 1, ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}) },
                    })
                    : null;
                if (st && custOk)
                    out.push({ ...c, data: st.name, store_id: Number(st.id) });
            }
            else if (c.coupon_type === 'zone_wise') {
                const cZones = (0, api_v1_helpers_1.parseJson)(c.data, []).map(String);
                if (zoneIds.some((z) => cZones.includes(String(z))))
                    out.push(c);
            }
            else if (c.store_id) {
                const st = await this.prisma.stores.findFirst({
                    where: { id: c.store_id, status: 1, ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}) },
                });
                if (st)
                    out.push(c);
            }
            else if (custOk) {
                out.push(c);
            }
        }
        return out;
    }
    async listAllCoupons(req, zoneHeader, moduleHeader, customerId, res) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required'));
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        const data = await this.fetchValidCoupons(zoneIds, (0, api_v1_helpers_1.parseModuleId)(moduleHeader), authUser ? String(authUser) : customerId);
        return res.status(200).json(data);
    }
    async listCoupons(req, zoneHeader, moduleHeader, res) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required'));
        const data = await this.fetchValidCoupons(zoneIds, (0, api_v1_helpers_1.parseModuleId)(moduleHeader), req.user.sub);
        return res.status(200).json(data);
    }
    async applyCoupon(req, code, storeId, res) {
        if (!code || !storeId) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'code and store_id are required.'));
        }
        const coupon = await this.prisma.coupons.findFirst({ where: { code, status: 1 } });
        if (!coupon)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('coupon', 'Not found'));
        const today = new Date();
        if ((coupon.expire_date && coupon.expire_date < today) || (coupon.start_date && coupon.start_date > today)) {
            return res.status(407).json((0, api_v1_helpers_1.apiError)('coupon', 'Coupon expired'));
        }
        const userId = BigInt(req.user.sub);
        const custArr = (0, api_v1_helpers_1.parseJson)(coupon.customer_id, ['all']).map(String);
        if (!custArr.includes('all') && !custArr.includes(String(userId))) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('coupon', 'You are not eligible for this coupon'));
        }
        if (coupon.limit && coupon.limit > 0) {
            const used = await this.prisma.orders.count({ where: { user_id: userId, coupon_code: code } });
            if (used >= coupon.limit) {
                return res.status(406).json((0, api_v1_helpers_1.apiError)('coupon', 'Coupon usage limit over'));
            }
        }
        return res.status(200).json(coupon);
    }
    async listCashback(req) {
        const customerId = String(req.user.sub);
        const today = new Date();
        const rows = await this.prisma.cash_backs.findMany({
            where: {
                status: 1,
                start_date: { lte: today },
                end_date: { gte: today },
            },
            orderBy: { cashback_amount: 'desc' },
        });
        const histories = await this.prisma.cash_back_histories.groupBy({
            by: ['cash_back_id'],
            where: { user_id: BigInt(customerId) },
            _count: { id: true },
        });
        const usedMap = new Map(histories.map((h) => [String(h.cash_back_id), h._count.id]));
        return rows.filter((cb) => {
            const custStr = String(cb.customer_id || '');
            const custOk = custStr.includes('all') || custStr.includes(customerId);
            if (!custOk)
                return false;
            if (cb.same_user_limit && cb.same_user_limit > 0) {
                const used = usedMap.get(String(cb.id)) || 0;
                if (used >= cb.same_user_limit)
                    return false;
            }
            return true;
        });
    }
    async getCashback(req, amountStr, res) {
        if (amountStr === undefined || amountStr === '') {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('amount', 'The amount field is required.'));
        }
        const amount = Number(amountStr);
        const list = await this.listCashback(req);
        let best = null;
        let bestAmt = 0;
        for (const cb of list) {
            if (amount < Number(cb.min_purchase || 0))
                continue;
            let calc = cb.cashback_type === 'percentage'
                ? (amount * Number(cb.cashback_amount || 0)) / 100
                : Number(cb.cashback_amount || 0);
            if (cb.max_discount && Number(cb.max_discount) > 0 && calc > Number(cb.max_discount)) {
                calc = Number(cb.max_discount);
            }
            if (calc > bestAmt) {
                bestAmt = calc;
                best = { ...cb, calculated_amount: Number(calc.toFixed(2)) };
            }
        }
        return res.status(200).json(best || { calculated_amount: 0 });
    }
};
exports.CartV1Controller = CartV1Controller;
__decorate([
    (0, common_1.Get)('customer/cart/list'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('guest_id')),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "getCarts", null);
__decorate([
    (0, common_1.Post)('customer/cart/add'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "addToCart", null);
__decorate([
    (0, common_1.Post)('customer/cart/update'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "updateCart", null);
__decorate([
    (0, common_1.Delete)('customer/cart/remove-item'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('cart_id')),
    __param(2, (0, common_1.Query)('guest_id')),
    __param(3, (0, common_1.Headers)('moduleid')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "removeCartItem", null);
__decorate([
    (0, common_1.Delete)('customer/cart/remove'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('guest_id')),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "clearCart", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/wish-list'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Headers)('latitude')),
    __param(4, (0, common_1.Headers)('longitude')),
    __param(5, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "getWishlist", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('customer/wish-list/add'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "addWishlist", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Delete)('customer/wish-list/remove'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('item_id')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "removeWishlist", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/wallet/transactions'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __param(3, (0, common_1.Query)('type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object, String]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "walletTransactions", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/loyalty-point/transactions'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "loyaltyTransactions", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/notifications'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "customerNotifications", null);
__decorate([
    (0, common_1.Get)('coupon/list/all'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Query)('customer_id')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "listAllCoupons", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('coupon/list'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "listCoupons", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('coupon/apply'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('code')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "applyCoupon", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('cashback/list'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "listCashback", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('cashback/getCashback'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('amount')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], CartV1Controller.prototype, "getCashback", null);
exports.CartV1Controller = CartV1Controller = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        user_access_token_service_1.UserAccessTokenService])
], CartV1Controller);
//# sourceMappingURL=cart-v1.controller.js.map