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
exports.StoreV1Controller = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../../prisma/prisma.service");
const api_v1_helpers_1 = require("../common/api-v1.helpers");
let StoreV1Controller = class StoreV1Controller {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    buildWhere(moduleId, zoneIds) {
        return {
            status: 1,
            ...(moduleId ? { module_id: moduleId } : {}),
            ...(zoneIds?.length ? { zone_id: { in: zoneIds } } : {}),
        };
    }
    sortAndFormat(stores, latHeader, lngHeader, sortByDistance = false) {
        const lat = latHeader ? Number(latHeader) : undefined;
        const lng = lngHeader ? Number(lngHeader) : undefined;
        const formatted = stores.map((s) => (0, api_v1_helpers_1.formatStoreForApi)(s, lat, lng));
        if (sortByDistance) {
            formatted.sort((a, b) => (a.distance ?? 99999999) - (b.distance ?? 99999999));
        }
        return formatted;
    }
    async getStores(filterData, moduleHeader, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = this.buildWhere((0, api_v1_helpers_1.parseModuleId)(moduleHeader), (0, api_v1_helpers_1.parseZoneIds)(zoneHeader));
        if (filterData === 'delivery')
            where.delivery = 1;
        if (filterData === 'take_away')
            where.take_away = 1;
        const orderBy = filterData === 'popular' || filterData === 'top_rated'
            ? { order_count: 'desc' }
            : { id: 'desc' };
        const [total_size, rows] = await Promise.all([
            this.prisma.stores.count({ where }),
            this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            stores: this.sortAndFormat(rows, latHeader, lngHeader, filterData === 'distance'),
        };
    }
    async getLatest(moduleHeader, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = this.buildWhere((0, api_v1_helpers_1.parseModuleId)(moduleHeader), (0, api_v1_helpers_1.parseZoneIds)(zoneHeader));
        const [total_size, rows] = await Promise.all([
            this.prisma.stores.count({ where }),
            this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { created_at: 'desc' } }),
        ]);
        return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
    }
    async getPopular(moduleHeader, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = this.buildWhere((0, api_v1_helpers_1.parseModuleId)(moduleHeader), (0, api_v1_helpers_1.parseZoneIds)(zoneHeader));
        const [total_size, rows] = await Promise.all([
            this.prisma.stores.count({ where }),
            this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
        ]);
        return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
    }
    async getRecommended(moduleHeader, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = { ...this.buildWhere((0, api_v1_helpers_1.parseModuleId)(moduleHeader), (0, api_v1_helpers_1.parseZoneIds)(zoneHeader)), featured: 1 };
        const [total_size, rows] = await Promise.all([
            this.prisma.stores.count({ where }),
            this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
        ]);
        return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
    }
    async getDiscounted(moduleHeader, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const discounts = await this.prisma.discounts.findMany({ select: { store_id: true } });
        const discStoreIds = [...new Set(discounts.map((d) => d.store_id))];
        const where = {
            ...this.buildWhere((0, api_v1_helpers_1.parseModuleId)(moduleHeader), (0, api_v1_helpers_1.parseZoneIds)(zoneHeader)),
            ...(discStoreIds.length ? { id: { in: discStoreIds } } : {}),
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.stores.count({ where }),
            this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
        ]);
        return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
    }
    async getTopRated(moduleHeader, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        return this.getPopular(moduleHeader, zoneHeader, latHeader, lngHeader, limit, offset);
    }
    async getTopOfferNearMe(moduleHeader, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = this.buildWhere((0, api_v1_helpers_1.parseModuleId)(moduleHeader), (0, api_v1_helpers_1.parseZoneIds)(zoneHeader));
        const [total_size, rows] = await Promise.all([
            this.prisma.stores.count({ where }),
            this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
        ]);
        return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader, true) };
    }
    async getCombinedStoreData(moduleHeader, zoneHeader, latHeader, lngHeader, filterData = 'all', limit = '20', offset = '1') {
        return this.getStores(filterData, moduleHeader, zoneHeader, latHeader, lngHeader, limit, offset);
    }
    async search(name = '', moduleHeader, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = {
            ...this.buildWhere((0, api_v1_helpers_1.parseModuleId)(moduleHeader), (0, api_v1_helpers_1.parseZoneIds)(zoneHeader)),
            ...(name.trim() ? { name: { contains: name.trim(), mode: 'insensitive' } } : {}),
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.stores.count({ where }),
            this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
        ]);
        return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
    }
    async getDetails(id, latHeader, lngHeader) {
        const store = await this.prisma.stores.findUnique({ where: { id: BigInt(id) } });
        if (!store)
            throw new common_1.NotFoundException('Store not found');
        const [items_count, schedules, discount] = await Promise.all([
            this.prisma.items.count({ where: { store_id: store.id, status: 1 } }),
            this.prisma.store_schedule.findMany({ where: { store_id: store.id }, orderBy: { day: 'asc' } }),
            this.prisma.discounts.findFirst({ where: { store_id: store.id } }),
        ]);
        const lat = latHeader ? Number(latHeader) : undefined;
        const lng = lngHeader ? Number(lngHeader) : undefined;
        return {
            ...(0, api_v1_helpers_1.formatStoreForApi)(store, lat, lng),
            items_count,
            schedules,
            discount: discount || null,
        };
    }
    async getPopularItems(id) {
        const items = await this.prisma.items.findMany({
            where: { store_id: BigInt(id), status: 1 },
            orderBy: { order_count: 'desc' },
            take: 20,
        });
        return items.map((it) => (0, api_v1_helpers_1.formatItemForApi)(it));
    }
    async getReviews(storeId, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const rows = await this.prisma.reviews.findMany({
            where: { store_id: BigInt(storeId), status: 1 },
            orderBy: { id: 'desc' },
            skip: (page - 1) * take,
            take,
        });
        const userIds = [...new Set(rows.map((r) => r.user_id))];
        const itemIds = [...new Set(rows.map((r) => r.item_id))];
        const [users, items] = await Promise.all([
            userIds.length
                ? this.prisma.users.findMany({
                    where: { id: { in: userIds } },
                    select: { id: true, f_name: true, l_name: true, image: true },
                })
                : Promise.resolve([]),
            itemIds.length
                ? this.prisma.items.findMany({ where: { id: { in: itemIds } }, select: { id: true, name: true, image: true } })
                : Promise.resolve([]),
        ]);
        const uMap = new Map(users.map((u) => [String(u.id), { ...u, image_full_url: (0, api_v1_helpers_1.fullUrl)('profile', u.image) }]));
        const iMap = new Map(items.map((i) => [String(i.id), { ...i, image_full_url: (0, api_v1_helpers_1.fullUrl)('product', i.image) }]));
        return rows.map((r) => ({
            ...r,
            customer: uMap.get(String(r.user_id)) || null,
            item: iMap.get(String(r.item_id)) || null,
        }));
    }
};
exports.StoreV1Controller = StoreV1Controller;
__decorate([
    (0, common_1.Get)('get-stores/:filter_data'),
    __param(0, (0, common_1.Param)('filter_data')),
    __param(1, (0, common_1.Headers)('moduleid')),
    __param(2, (0, common_1.Headers)('zoneid')),
    __param(3, (0, common_1.Headers)('latitude')),
    __param(4, (0, common_1.Headers)('longitude')),
    __param(5, (0, common_1.Query)('limit')),
    __param(6, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getStores", null);
__decorate([
    (0, common_1.Get)('latest'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getLatest", null);
__decorate([
    (0, common_1.Get)('popular'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getPopular", null);
__decorate([
    (0, common_1.Get)('recommended'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getRecommended", null);
__decorate([
    (0, common_1.Get)('discounted'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getDiscounted", null);
__decorate([
    (0, common_1.Get)('top-rated'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getTopRated", null);
__decorate([
    (0, common_1.Get)('top-offer-near-me'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getTopOfferNearMe", null);
__decorate([
    (0, common_1.Get)('get-data'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('filter_data')),
    __param(5, (0, common_1.Query)('limit')),
    __param(6, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getCombinedStoreData", null);
__decorate([
    (0, common_1.Get)('search'),
    __param(0, (0, common_1.Query)('name')),
    __param(1, (0, common_1.Headers)('moduleid')),
    __param(2, (0, common_1.Headers)('zoneid')),
    __param(3, (0, common_1.Headers)('latitude')),
    __param(4, (0, common_1.Headers)('longitude')),
    __param(5, (0, common_1.Query)('limit')),
    __param(6, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "search", null);
__decorate([
    (0, common_1.Get)('details/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Headers)('latitude')),
    __param(2, (0, common_1.Headers)('longitude')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getDetails", null);
__decorate([
    (0, common_1.Get)('popular-items/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getPopularItems", null);
__decorate([
    (0, common_1.Get)('reviews'),
    __param(0, (0, common_1.Query)('store_id')),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], StoreV1Controller.prototype, "getReviews", null);
exports.StoreV1Controller = StoreV1Controller = __decorate([
    (0, common_1.Controller)('v1/stores'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], StoreV1Controller);
//# sourceMappingURL=store-v1.controller.js.map