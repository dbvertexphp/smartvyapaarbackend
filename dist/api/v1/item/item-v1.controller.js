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
exports.ItemV1Controller = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../../prisma/prisma.service");
const user_auth_guard_1 = require("../../../user/auth/V1/user-auth.guard");
const api_v1_helpers_1 = require("../common/api-v1.helpers");
let ItemV1Controller = class ItemV1Controller {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getZoneStoreIds(zoneHeader, moduleId) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return undefined;
        const stores = await this.prisma.stores.findMany({
            where: {
                status: 1,
                zone_id: { in: zoneIds },
                ...(moduleId ? { module_id: moduleId } : {}),
            },
            select: { id: true },
        });
        return stores.map((s) => s.id);
    }
    async enrichItems(items) {
        if (!items.length)
            return [];
        const storeIds = [...new Set(items.map((i) => i.store_id).filter(Boolean))];
        const unitIds = [
            ...new Set(items.map((i) => i.unit_id).filter((x) => x !== null)),
        ];
        const modIds = [...new Set(items.map((i) => i.module_id).filter(Boolean))];
        const [stores, units, mods] = await Promise.all([
            storeIds.length
                ? this.prisma.stores.findMany({ where: { id: { in: storeIds } } })
                : Promise.resolve([]),
            unitIds.length
                ? this.prisma.units.findMany({ where: { id: { in: unitIds } } })
                : Promise.resolve([]),
            modIds.length
                ? this.prisma.modules.findMany({ where: { id: { in: modIds } } })
                : Promise.resolve([]),
        ]);
        const storeMap = new Map(stores.map((s) => [String(s.id), s]));
        const unitMap = new Map(units.map((u) => [String(u.id), u]));
        const modMap = new Map(mods.map((m) => [String(m.id), m.module_type]));
        return items.map((it) => (0, api_v1_helpers_1.formatItemForApi)(it, storeMap.get(String(it.store_id)), it.unit_id ? unitMap.get(String(it.unit_id)) : undefined, modMap.get(String(it.module_id))));
    }
    buildBaseWhere(moduleId, storeId, categoryId, type, zoneStoreIds) {
        const where = { status: 1, is_approved: 1 };
        if (moduleId)
            where.module_id = moduleId;
        if (storeId && /^\d+$/.test(storeId))
            where.store_id = BigInt(storeId);
        else if (zoneStoreIds)
            where.store_id = { in: zoneStoreIds };
        if (categoryId && /^\d+$/.test(categoryId) && Number(categoryId) > 0)
            where.category_id = BigInt(categoryId);
        if (type === 'veg')
            where.veg = 1;
        else if (type === 'non_veg')
            where.veg = 0;
        return where;
    }
    async getGenericNameList() {
        const rows = await this.prisma.generic_names.findMany({
            select: { generic_name: true },
        });
        return rows.map((r) => r.generic_name);
    }
    async getAllergyNameList() {
        const rows = await this.prisma.allergies.findMany({
            select: { allergy: true },
        });
        return rows.map((r) => r.allergy);
    }
    async getNutritionNameList() {
        const rows = await this.prisma.nutritions.findMany({
            select: { nutrition: true },
        });
        return rows.map((r) => r.nutrition);
    }
    testJson() {
        return { message: 'clean' };
    }
    async getLatest(moduleHeader, zoneHeader, storeId, categoryId, type, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const where = this.buildBaseWhere(modId, storeId, categoryId, type, zStores);
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { id: 'desc' },
            }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            products: await this.enrichItems(rows),
        };
    }
    async getNewArrival(moduleHeader, zoneHeader, type, limit = '20', offset = '1') {
        return this.getLatest(moduleHeader, zoneHeader, undefined, undefined, type, limit, offset);
    }
    async getPopular(moduleHeader, zoneHeader, type, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const where = this.buildBaseWhere(modId, undefined, undefined, type, zStores);
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { order_count: 'desc' },
            }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            products: await this.enrichItems(rows),
        };
    }
    async getMostReviewed(moduleHeader, zoneHeader, type, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const where = this.buildBaseWhere(modId, undefined, undefined, type, zStores);
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: [{ rating_count: 'desc' }, { avg_rating: 'desc' }],
            }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            products: await this.enrichItems(rows),
        };
    }
    async getDiscounted(moduleHeader, zoneHeader, type, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const where = {
            ...this.buildBaseWhere(modId, undefined, undefined, type, zStores),
            discount: { gt: 0 },
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { discount: 'desc' },
            }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            products: await this.enrichItems(rows),
        };
    }
    async getSetMenus(moduleHeader, zoneHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const rows = await this.prisma.items.findMany({
            where: this.buildBaseWhere(modId, undefined, undefined, undefined, zStores),
            orderBy: { id: 'desc' },
            take: 20,
        });
        return this.enrichItems(rows);
    }
    async getRecommended(moduleHeader, zoneHeader, storeId, type, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const where = {
            ...this.buildBaseWhere(modId, storeId, undefined, type, zStores),
            recommended: 1,
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { id: 'desc' },
            }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            products: await this.enrichItems(rows),
        };
    }
    async getPopularBasicProducts(moduleHeader, zoneHeader, productId, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const basicDetails = await this.prisma.pharmacy_item_details.findMany({
            where: { is_basic: 1 },
            select: { item_id: true },
        });
        const basicIds = basicDetails
            .map((d) => d.item_id)
            .filter((x) => x !== null);
        const where = {
            ...this.buildBaseWhere(modId, undefined, undefined, undefined, zStores),
            ...(basicIds.length ? { id: { in: basicIds } } : {}),
            ...(productId && /^\d+$/.test(productId)
                ? { NOT: { id: BigInt(productId) } }
                : {}),
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { order_count: 'desc' },
            }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            products: await this.enrichItems(rows),
        };
    }
    async getCartSuggestProducts(moduleHeader, zoneHeader, storeId, limit = '10') {
        const take = Math.min(50, Math.max(1, Number(limit) || 10));
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const where = this.buildBaseWhere(modId, storeId, undefined, undefined, zStores);
        const rows = await this.prisma.items.findMany({
            where,
            take,
            orderBy: { order_count: 'desc' },
        });
        return this.enrichItems(rows);
    }
    async getStoreConditionProducts(moduleHeader, zoneHeader, storeId, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const condDetails = await this.prisma.pharmacy_item_details.findMany({
            where: { common_condition_id: { not: null } },
            select: { item_id: true },
        });
        const itemIds = condDetails
            .map((d) => d.item_id)
            .filter((x) => x !== null);
        const where = {
            ...this.buildBaseWhere(modId, storeId, undefined, undefined, zStores),
            ...(itemIds.length ? { id: { in: itemIds } } : {}),
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { id: 'desc' },
            }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            products: await this.enrichItems(rows),
        };
    }
    async search(name = '', moduleHeader, zoneHeader, categoryId, categoryIdsRaw, storeId, type, minPrice, maxPrice, ratingCount, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const catIds = (0, api_v1_helpers_1.parseJson)(categoryIdsRaw, [])
            .filter((x) => /^\d+$/.test(String(x)))
            .map((x) => BigInt(x));
        const where = {
            ...this.buildBaseWhere(modId, storeId, categoryId, type, zStores),
            ...(catIds.length ? { category_id: { in: catIds } } : {}),
            ...(ratingCount ? { avg_rating: { gte: Number(ratingCount) } } : {}),
            ...(minPrice || maxPrice
                ? {
                    price: {
                        ...(minPrice ? { gte: Number(minPrice) } : {}),
                        ...(maxPrice ? { lte: Number(maxPrice) } : {}),
                    },
                }
                : {}),
            ...(name.trim()
                ? {
                    OR: [
                        { name: { contains: name.trim(), mode: 'insensitive' } },
                        { description: { contains: name.trim(), mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { order_count: 'desc' },
            }),
        ]);
        const foundCatIds = [
            ...new Set(rows.map((r) => r.category_id).filter((x) => x !== null)),
        ];
        const categories = foundCatIds.length
            ? await this.prisma.categories.findMany({
                where: { id: { in: foundCatIds }, status: 1 },
            })
            : [];
        return {
            total_size,
            limit: take,
            offset: page,
            products: await this.enrichItems(rows),
            categories,
        };
    }
    async searchSuggestion(name = '', moduleHeader, zoneHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const [items, stores] = await Promise.all([
            this.prisma.items.findMany({
                where: {
                    ...this.buildBaseWhere(modId, undefined, undefined, undefined, zStores),
                    name: { contains: name, mode: 'insensitive' },
                },
                select: { id: true, name: true, image: true, price: true },
                take: 10,
            }),
            this.prisma.stores.findMany({
                where: {
                    status: 1,
                    ...(modId ? { module_id: modId } : {}),
                    ...(zStores ? { id: { in: zStores } } : {}),
                    name: { contains: name, mode: 'insensitive' },
                },
                select: { id: true, name: true, logo: true },
                take: 5,
            }),
        ]);
        return {
            items: items.map((i) => ({
                ...i,
                image_full_url: (0, api_v1_helpers_1.fullUrl)('product', i.image),
            })),
            stores: stores.map((s) => ({
                ...s,
                logo_full_url: (0, api_v1_helpers_1.fullUrl)('store', s.logo),
            })),
        };
    }
    async itemOrStoreSearch(name = '', moduleHeader, zoneHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zStores = await this.getZoneStoreIds(zoneHeader, modId);
        const [items, stores] = await Promise.all([
            this.prisma.items.findMany({
                where: {
                    ...this.buildBaseWhere(modId, undefined, undefined, undefined, zStores),
                    name: { contains: name, mode: 'insensitive' },
                },
                take: 15,
            }),
            this.prisma.stores.findMany({
                where: {
                    status: 1,
                    ...(modId ? { module_id: modId } : {}),
                    ...(zStores ? { id: { in: zStores } } : {}),
                    name: { contains: name, mode: 'insensitive' },
                },
                take: 10,
            }),
        ]);
        return {
            items: await this.enrichItems(items),
            stores: stores.map((s) => (0, api_v1_helpers_1.formatStoreForApi)(s)),
        };
    }
    async getProducts(moduleHeader, zoneHeader, storeId, categoryId, type, limit = '20', offset = '1') {
        return this.getLatest(moduleHeader, zoneHeader, storeId, categoryId, type, limit, offset);
    }
    async getDetails(id) {
        const item = await this.prisma.items.findUnique({
            where: { id: BigInt(id) },
        });
        if (!item)
            throw new common_1.NotFoundException('Item not found');
        const [enriched] = await this.enrichItems([item]);
        const store = await this.prisma.stores.findUnique({
            where: { id: item.store_id },
        });
        return { ...enriched, store: store ? (0, api_v1_helpers_1.formatStoreForApi)(store) : null };
    }
    async getRelated(itemId) {
        const item = await this.prisma.items.findUnique({
            where: { id: BigInt(itemId) },
        });
        if (!item)
            return [];
        const rows = await this.prisma.items.findMany({
            where: { status: 1, category_id: item.category_id, NOT: { id: item.id } },
            take: 10,
            orderBy: { order_count: 'desc' },
        });
        return this.enrichItems(rows);
    }
    async getRelatedStoreItems(itemId) {
        const item = await this.prisma.items.findUnique({
            where: { id: BigInt(itemId) },
        });
        if (!item)
            return [];
        const rows = await this.prisma.items.findMany({
            where: { status: 1, store_id: item.store_id, NOT: { id: item.id } },
            take: 10,
            orderBy: { order_count: 'desc' },
        });
        return this.enrichItems(rows);
    }
    async getReviews(itemId, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = { item_id: BigInt(itemId), status: 1 };
        const [total_size, rows] = await Promise.all([
            this.prisma.reviews.count({ where }),
            this.prisma.reviews.findMany({
                where,
                orderBy: { id: 'desc' },
                skip: (page - 1) * take,
                take,
            }),
        ]);
        const userIds = [...new Set(rows.map((r) => r.user_id))];
        const users = userIds.length
            ? await this.prisma.users.findMany({
                where: { id: { in: userIds } },
                select: { id: true, f_name: true, l_name: true, image: true },
            })
            : [];
        const uMap = new Map(users.map((u) => [
            String(u.id),
            { ...u, image_full_url: (0, api_v1_helpers_1.fullUrl)('profile', u.image) },
        ]));
        return {
            total_size,
            limit: take,
            offset: page,
            reviews: rows.map((r) => ({
                ...r,
                customer: uMap.get(String(r.user_id)) || null,
            })),
        };
    }
    async getRating(itemId) {
        const reviews = await this.prisma.reviews.findMany({
            where: { item_id: BigInt(itemId), status: 1 },
            select: { rating: true },
        });
        const count = reviews.length;
        const avg = count
            ? reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / count
            : 0;
        return Number(avg.toFixed(2));
    }
    async submitReview(req, body, res) {
        if (!body?.item_id ||
            !body?.order_id ||
            !body?.comment ||
            body?.rating === undefined) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'item_id, order_id, comment, and rating are required.'));
        }
        const item = await this.prisma.items.findUnique({
            where: { id: BigInt(body.item_id) },
        });
        if (!item)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('item_id', 'Item not found'));
        const dup = await this.prisma.reviews.findFirst({
            where: {
                item_id: item.id,
                user_id: BigInt(req.user.sub),
                order_id: BigInt(body.order_id),
            },
        });
        if (dup)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('review', 'Already submitted'));
        const now = new Date();
        const review = await this.prisma.reviews.create({
            data: {
                item_id: item.id,
                user_id: BigInt(req.user.sub),
                order_id: BigInt(body.order_id),
                comment: String(body.comment),
                rating: Math.min(5, Math.max(1, Number(body.rating))),
                status: 1,
                module_id: item.module_id,
                store_id: item.store_id,
                created_at: now,
                updated_at: now,
            },
        });
        await this.prisma.order_references.updateMany({
            where: { order_id: BigInt(body.order_id) },
            data: { is_reviewed: 1, updated_at: now },
        });
        return res
            .status(200)
            .json({ message: 'Review submitted successfully', review });
    }
};
exports.ItemV1Controller = ItemV1Controller;
__decorate([
    (0, common_1.Get)('item/get-generic-name-list'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getGenericNameList", null);
__decorate([
    (0, common_1.Get)('item/get-allergy-name-list'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getAllergyNameList", null);
__decorate([
    (0, common_1.Get)('item/get-nutrition-name-list'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getNutritionNameList", null);
__decorate([
    (0, common_1.Get)('items/test-json'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ItemV1Controller.prototype, "testJson", null);
__decorate([
    (0, common_1.Get)('items/latest'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Query)('category_id')),
    __param(4, (0, common_1.Query)('type')),
    __param(5, (0, common_1.Query)('limit')),
    __param(6, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getLatest", null);
__decorate([
    (0, common_1.Get)('items/new-arrival'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('type')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getNewArrival", null);
__decorate([
    (0, common_1.Get)('items/popular'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('type')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getPopular", null);
__decorate([
    (0, common_1.Get)('items/most-reviewed'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('type')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getMostReviewed", null);
__decorate([
    (0, common_1.Get)('items/discounted'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('type')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getDiscounted", null);
__decorate([
    (0, common_1.Get)('items/set-menu'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getSetMenus", null);
__decorate([
    (0, common_1.Get)('items/recommended'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Query)('type')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getRecommended", null);
__decorate([
    (0, common_1.Get)('items/basic'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('product_id')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getPopularBasicProducts", null);
__decorate([
    (0, common_1.Get)('items/suggested'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getCartSuggestProducts", null);
__decorate([
    (0, common_1.Get)('items/common-conditions'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getStoreConditionProducts", null);
__decorate([
    (0, common_1.Get)('items/search'),
    __param(0, (0, common_1.Query)('name')),
    __param(1, (0, common_1.Headers)('moduleid')),
    __param(2, (0, common_1.Headers)('zoneid')),
    __param(3, (0, common_1.Query)('category_id')),
    __param(4, (0, common_1.Query)('category_ids')),
    __param(5, (0, common_1.Query)('store_id')),
    __param(6, (0, common_1.Query)('type')),
    __param(7, (0, common_1.Query)('min_price')),
    __param(8, (0, common_1.Query)('max_price')),
    __param(9, (0, common_1.Query)('rating_count')),
    __param(10, (0, common_1.Query)('limit')),
    __param(11, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "search", null);
__decorate([
    (0, common_1.Get)('items/search-suggestion'),
    __param(0, (0, common_1.Query)('name')),
    __param(1, (0, common_1.Headers)('moduleid')),
    __param(2, (0, common_1.Headers)('zoneid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "searchSuggestion", null);
__decorate([
    (0, common_1.Get)('items/item-or-store-search'),
    __param(0, (0, common_1.Query)('name')),
    __param(1, (0, common_1.Headers)('moduleid')),
    __param(2, (0, common_1.Headers)('zoneid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "itemOrStoreSearch", null);
__decorate([
    (0, common_1.Get)('items/get-products'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('store_id')),
    __param(3, (0, common_1.Query)('category_id')),
    __param(4, (0, common_1.Query)('type')),
    __param(5, (0, common_1.Query)('limit')),
    __param(6, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getProducts", null);
__decorate([
    (0, common_1.Get)('items/details/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getDetails", null);
__decorate([
    (0, common_1.Get)('items/related-items/:item_id'),
    __param(0, (0, common_1.Param)('item_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getRelated", null);
__decorate([
    (0, common_1.Get)('items/related-store-items/:item_id'),
    __param(0, (0, common_1.Param)('item_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getRelatedStoreItems", null);
__decorate([
    (0, common_1.Get)('items/reviews/:item_id'),
    __param(0, (0, common_1.Param)('item_id')),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getReviews", null);
__decorate([
    (0, common_1.Get)('items/rating/:item_id'),
    __param(0, (0, common_1.Param)('item_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "getRating", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('items/reviews/submit'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], ItemV1Controller.prototype, "submitReview", null);
exports.ItemV1Controller = ItemV1Controller = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ItemV1Controller);
//# sourceMappingURL=item-v1.controller.js.map