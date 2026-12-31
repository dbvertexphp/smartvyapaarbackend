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
exports.CatalogV1Controller = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../../prisma/prisma.service");
const api_v1_helpers_1 = require("../common/api-v1.helpers");
let CatalogV1Controller = class CatalogV1Controller {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getCombinedData(zoneHeader, moduleHeader, latHeader, lngHeader, listType, dataType = 'all', name, categoryIdsRaw, brandIdsRaw, minPrice, maxPrice, ratingCount, limit = '10', offset = '1', res) {
        if (!['item', 'store'].includes(listType || '')) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('list_type', 'list_type must be item or store.'));
        }
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required'));
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const take = Math.min(100, Math.max(1, Number(limit) || 10));
        const page = Math.max(1, Number(offset) || 1);
        const storesInZone = await this.prisma.stores.findMany({
            where: { status: 1, zone_id: { in: zoneIds }, ...(modId ? { module_id: modId } : {}) },
            select: { id: true },
        });
        const zoneStoreIds = storesInZone.map((s) => s.id);
        if (listType === 'item') {
            const catIds = (0, api_v1_helpers_1.parseJson)(categoryIdsRaw, [])
                .filter((x) => /^\d+$/.test(String(x)))
                .map((x) => BigInt(x));
            const brandIds = (0, api_v1_helpers_1.parseJson)(brandIdsRaw, [])
                .filter((x) => /^\d+$/.test(String(x)))
                .map((x) => BigInt(x));
            let brandItemIds;
            if (brandIds.length) {
                const bDetails = await this.prisma.ecommerce_item_details.findMany({
                    where: { brand_id: { in: brandIds } },
                    select: { item_id: true },
                });
                brandItemIds = bDetails.map((d) => d.item_id).filter((x) => x !== null);
            }
            const where = {
                status: 1,
                store_id: { in: zoneStoreIds },
                ...(modId ? { module_id: modId } : {}),
                ...(catIds.length ? { category_id: { in: catIds } } : {}),
                ...(brandItemIds ? { id: { in: brandItemIds } } : {}),
                ...(dataType === 'discounted' ? { discount: { gt: 0 } } : {}),
                ...(ratingCount ? { avg_rating: { gte: Number(ratingCount) } } : {}),
                ...(minPrice || maxPrice
                    ? {
                        price: {
                            ...(minPrice ? { gte: Number(minPrice) } : {}),
                            ...(maxPrice ? { lte: Number(maxPrice) } : {}),
                        },
                    }
                    : {}),
                ...(name?.trim() ? { name: { contains: name.trim(), mode: 'insensitive' } } : {}),
            };
            const [total_size, rows] = await Promise.all([
                this.prisma.items.count({ where }),
                this.prisma.items.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
            ]);
            return res.status(200).json({
                total_size,
                limit: take,
                offset: page,
                products: rows.map((r) => (0, api_v1_helpers_1.formatItemForApi)(r)),
                categories: [],
            });
        }
        const storeWhere = {
            status: 1,
            zone_id: { in: zoneIds },
            ...(modId ? { module_id: modId } : {}),
            ...(name?.trim() ? { name: { contains: name.trim(), mode: 'insensitive' } } : {}),
        };
        const [total_size, sRows] = await Promise.all([
            this.prisma.stores.count({ where: storeWhere }),
            this.prisma.stores.findMany({ where: storeWhere, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
        ]);
        const lat = latHeader ? Number(latHeader) : undefined;
        const lng = lngHeader ? Number(lngHeader) : undefined;
        return res.status(200).json({
            total_size,
            limit: take,
            offset: page,
            stores: sRows.map((s) => (0, api_v1_helpers_1.formatStoreForApi)(s, lat, lng)),
        });
    }
    async getCategories(moduleHeader, search) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const cats = await this.prisma.categories.findMany({
            where: {
                status: 1,
                parent_id: 0,
                ...(modId ? { module_id: modId } : {}),
                ...(search?.trim() ? { name: { contains: search.trim(), mode: 'insensitive' } } : {}),
            },
            orderBy: [{ priority: 'desc' }, { id: 'asc' }],
        });
        return cats.map((c) => ({ ...c, image_full_url: (0, api_v1_helpers_1.fullUrl)('category', c.image) }));
    }
    async getChildes(categoryId) {
        const rows = await this.prisma.categories.findMany({
            where: { parent_id: Number(categoryId), status: 1 },
            orderBy: [{ priority: 'desc' }, { id: 'asc' }],
        });
        return rows.map((c) => ({ ...c, image_full_url: (0, api_v1_helpers_1.fullUrl)('category', c.image) }));
    }
    async getCategoryItemsList(catIdsRaw, moduleHeader, limit = '20', offset = '1') {
        const catIds = (0, api_v1_helpers_1.parseJson)(catIdsRaw, [])
            .filter((x) => /^\d+$/.test(String(x)))
            .map((x) => BigInt(x));
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const where = {
            status: 1,
            ...(modId ? { module_id: modId } : {}),
            ...(catIds.length ? { category_id: { in: catIds } } : {}),
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
        ]);
        return { total_size, limit: take, offset: page, products: rows.map((r) => (0, api_v1_helpers_1.formatItemForApi)(r)) };
    }
    async getCategoryStoresList(catIdsRaw, zoneHeader, latHeader, lngHeader, limit = '20', offset = '1') {
        const catIds = (0, api_v1_helpers_1.parseJson)(catIdsRaw, [])
            .filter((x) => /^\d+$/.test(String(x)))
            .map((x) => BigInt(x));
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const itemStores = await this.prisma.items.findMany({
            where: { status: 1, ...(catIds.length ? { category_id: { in: catIds } } : {}) },
            select: { store_id: true },
            distinct: ['store_id'],
        });
        const ids = itemStores.map((x) => x.store_id);
        const where = { id: { in: ids }, status: 1, ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}) };
        const [total_size, rows] = ids.length
            ? await Promise.all([
                this.prisma.stores.count({ where }),
                this.prisma.stores.findMany({ where, skip: (page - 1) * take, take }),
            ])
            : [0, []];
        const lat = latHeader ? Number(latHeader) : undefined;
        const lng = lngHeader ? Number(lngHeader) : undefined;
        return { total_size, limit: take, offset: page, stores: rows.map((s) => (0, api_v1_helpers_1.formatStoreForApi)(s, lat, lng)) };
    }
    async getFeaturedCategoryItems(moduleHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const cats = await this.prisma.categories.findMany({
            where: { status: 1, featured: 1, ...(modId ? { module_id: modId } : {}) },
        });
        const catIds = cats.map((c) => c.id);
        const products = catIds.length
            ? await this.prisma.items.findMany({
                where: { category_id: { in: catIds }, status: 1 },
                take: 50,
                orderBy: { order_count: 'desc' },
            })
            : [];
        return {
            categories: cats.map((c) => ({ ...c, image_full_url: (0, api_v1_helpers_1.fullUrl)('category', c.image) })),
            products: products.map((p) => (0, api_v1_helpers_1.formatItemForApi)(p)),
        };
    }
    async getPopularCategories(moduleHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const rows = await this.prisma.categories.findMany({
            where: { status: 1, ...(modId ? { module_id: modId } : {}) },
            orderBy: [{ priority: 'desc' }, { featured: 'desc' }],
            take: 20,
        });
        return rows.map((c) => ({ ...c, image_full_url: (0, api_v1_helpers_1.fullUrl)('category', c.image) }));
    }
    async getAllCategoryItems(categoryId) {
        const rows = await this.prisma.items.findMany({
            where: { category_id: BigInt(categoryId), status: 1 },
            orderBy: { id: 'desc' },
        });
        return rows.map((r) => (0, api_v1_helpers_1.formatItemForApi)(r));
    }
    async getCategoryItems(categoryId, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = { category_id: BigInt(categoryId), status: 1 };
        const [total_size, rows] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
        ]);
        return { total_size, limit: take, offset: page, products: rows.map((r) => (0, api_v1_helpers_1.formatItemForApi)(r)) };
    }
    async getCategoryStores(categoryId, latHeader, lngHeader, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const itemStoreIds = await this.prisma.items.findMany({
            where: { category_id: BigInt(categoryId), status: 1 },
            select: { store_id: true },
            distinct: ['store_id'],
        });
        const ids = itemStoreIds.map((x) => x.store_id);
        const rows = ids.length
            ? await this.prisma.stores.findMany({ where: { id: { in: ids }, status: 1 }, skip: (page - 1) * take, take })
            : [];
        const lat = latHeader ? Number(latHeader) : undefined;
        const lng = lngHeader ? Number(lngHeader) : undefined;
        return { total_size: ids.length, limit: take, offset: page, stores: rows.map((s) => (0, api_v1_helpers_1.formatStoreForApi)(s, lat, lng)) };
    }
    async getConditions(search) {
        const rows = await this.prisma.common_conditions.findMany({
            where: {
                status: 1,
                ...(search?.trim() ? { name: { contains: search.trim(), mode: 'insensitive' } } : {}),
            },
            orderBy: { id: 'desc' },
        });
        const counts = await this.prisma.pharmacy_item_details.groupBy({
            by: ['common_condition_id'],
            _count: { id: true },
        });
        const cMap = new Map(counts.map((c) => [String(c.common_condition_id), c._count.id]));
        return rows.map((r) => ({ ...r, items_count: cMap.get(String(r.id)) ?? 0 }));
    }
    async getCommonConditionList() {
        return this.prisma.common_conditions.findMany({
            where: { status: 1 },
            select: { id: true, name: true },
        });
    }
    async getConditionProducts(condId, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const details = await this.prisma.pharmacy_item_details.findMany({
            where: { common_condition_id: BigInt(condId) },
            select: { item_id: true },
        });
        const itemIds = details.map((d) => d.item_id).filter((x) => x !== null);
        const rows = itemIds.length
            ? await this.prisma.items.findMany({
                where: { id: { in: itemIds }, status: 1 },
                skip: (page - 1) * take,
                take,
                orderBy: { id: 'desc' },
            })
            : [];
        return { total_size: itemIds.length, limit: take, offset: page, products: rows.map((r) => (0, api_v1_helpers_1.formatItemForApi)(r)) };
    }
    async getBrands(search) {
        const rows = await this.prisma.brands.findMany({
            where: {
                status: 1,
                ...(search?.trim() ? { name: { contains: search.trim(), mode: 'insensitive' } } : {}),
            },
            orderBy: { id: 'desc' },
        });
        const counts = await this.prisma.ecommerce_item_details.groupBy({
            by: ['brand_id'],
            _count: { id: true },
        });
        const cMap = new Map(counts.map((c) => [String(c.brand_id), c._count.id]));
        return rows.map((b) => ({
            ...b,
            image_full_url: (0, api_v1_helpers_1.fullUrl)('brand', b.image),
            items_count: cMap.get(String(b.id)) ?? 0,
        }));
    }
    async getBrandItems(brandId, limit = '20', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const details = await this.prisma.ecommerce_item_details.findMany({
            where: { brand_id: BigInt(brandId) },
            select: { item_id: true },
        });
        const itemIds = details.map((d) => d.item_id).filter((x) => x !== null);
        const rows = itemIds.length
            ? await this.prisma.items.findMany({
                where: { id: { in: itemIds }, status: 1 },
                skip: (page - 1) * take,
                take,
                orderBy: { id: 'desc' },
            })
            : [];
        return { total_size: itemIds.length, limit: take, offset: page, products: rows.map((r) => (0, api_v1_helpers_1.formatItemForApi)(r)) };
    }
    async getBanners(moduleHeader, zoneHeader, featured, res) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required'));
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const [banners, campaigns] = await Promise.all([
            this.prisma.banners.findMany({
                where: {
                    status: 1,
                    zone_id: { in: zoneIds },
                    ...(modId ? { module_id: modId } : {}),
                    ...(featured ? { featured: 1 } : {}),
                },
                orderBy: { id: 'desc' },
            }),
            featured
                ? Promise.resolve([])
                : this.prisma.campaigns.findMany({
                    where: { status: 1, ...(modId ? { module_id: modId } : {}) },
                    orderBy: { id: 'desc' },
                }),
        ]);
        return res.status(200).json({
            campaigns: campaigns.map((c) => ({
                ...c,
                image_full_url: (0, api_v1_helpers_1.fullUrl)('campaign', c.image),
                available_time_starts: (0, api_v1_helpers_1.formatTimeOnly)(c.start_time),
                available_time_ends: (0, api_v1_helpers_1.formatTimeOnly)(c.end_time),
            })),
            banners: banners.map((b) => ({
                ...b,
                image_full_url: (0, api_v1_helpers_1.fullUrl)('banner', b.image),
            })),
        });
    }
    async getStoreBanners(storeId, zoneHeader, moduleHeader, res) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required'));
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const rows = await this.prisma.banners.findMany({
            where: {
                status: 1,
                zone_id: { in: zoneIds },
                ...(modId ? { module_id: modId } : {}),
                data: storeId,
            },
            orderBy: { id: 'desc' },
        });
        return res.status(200).json(rows.map((b) => ({ ...b, image_full_url: (0, api_v1_helpers_1.fullUrl)('banner', b.image) })));
    }
    async getOtherBanners(moduleHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const [mod, rows] = await Promise.all([
            modId ? this.prisma.modules.findUnique({ where: { id: modId } }) : Promise.resolve(null),
            this.prisma.module_wise_banners.findMany({
                where: { status: 1, type: 'promotional_banner', ...(modId ? { module_id: modId } : {}) },
            }),
        ]);
        if (mod?.module_type === 'parcel') {
            return {
                banners: rows.map((b) => ({ ...b, value_full_url: (0, api_v1_helpers_1.fullUrl)('promotional_banner', b.value) })),
            };
        }
        const out = {};
        for (const b of rows) {
            if (!b.key)
                continue;
            out[b.key] = b.value;
            out[`${b.key}_full_url`] = (0, api_v1_helpers_1.fullUrl)('promotional_banner', b.value);
        }
        return Object.keys(out).length ? out : null;
    }
    async getVideoContent(moduleHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const rows = await this.prisma.module_wise_banners.findMany({
            where: { status: 1, type: 'video_banner_content', ...(modId ? { module_id: modId } : {}) },
        });
        const mainKeys = ['section_title', 'banner_type', 'banner_video', 'banner_image', 'banner_video_content'];
        const contentKeys = ['content1_title', 'content1_subtitle', 'content2_title', 'content2_subtitle', 'content3_title', 'content3_subtitle'];
        const out = {
            banner_contents: rows.filter((r) => r.key && contentKeys.includes(r.key)),
        };
        for (const r of rows.filter((x) => x.key && mainKeys.includes(x.key))) {
            const k = r.key;
            out[k] = r.value;
            if (k === 'banner_video_content')
                out[`${k}_full_url`] = (0, api_v1_helpers_1.fullUrl)('promotional_banner/video', r.value);
            if (k === 'banner_image')
                out[`${k}_full_url`] = (0, api_v1_helpers_1.fullUrl)('promotional_banner', r.value);
        }
        return out;
    }
    async getWhyChoose(moduleHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const banners = await this.prisma.module_wise_why_chooses.findMany({
            where: { status: 1, ...(modId ? { module_id: modId } : {}) },
        });
        return {
            banners: banners.map((b) => ({ ...b, image_full_url: (0, api_v1_helpers_1.fullUrl)('why_choose', b.image) })),
        };
    }
    async getBasicCampaigns(moduleHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const today = new Date();
        const rows = await this.prisma.campaigns.findMany({
            where: {
                status: 1,
                ...(modId ? { module_id: modId } : {}),
                OR: [{ end_date: null }, { end_date: { gte: today } }],
            },
            orderBy: { id: 'desc' },
        });
        return rows.map((c) => ({
            ...c,
            image_full_url: (0, api_v1_helpers_1.fullUrl)('campaign', c.image),
            available_time_starts: (0, api_v1_helpers_1.formatTimeOnly)(c.start_time),
            available_time_ends: (0, api_v1_helpers_1.formatTimeOnly)(c.end_time),
        }));
    }
    async getBasicCampaignDetails(id, zoneHeader, latHeader, lngHeader, res) {
        if (!id)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('basic_campaign_id', 'The basic campaign id field is required.'));
        const cid = BigInt(id);
        const campaign = await this.prisma.campaigns.findUnique({ where: { id: cid } });
        if (!campaign)
            return res.status(200).json([]);
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        const pivotRows = await this.prisma.$queryRaw `
      SELECT store_id FROM campaign_store WHERE campaign_id = ${cid} AND campaign_status = 'confirmed'
    `;
        const sIds = pivotRows.map((p) => p.store_id);
        const stores = sIds.length
            ? await this.prisma.stores.findMany({
                where: { id: { in: sIds }, status: 1, ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}) },
            })
            : [];
        const lat = latHeader ? Number(latHeader) : undefined;
        const lng = lngHeader ? Number(lngHeader) : undefined;
        return res.status(200).json({
            ...campaign,
            image_full_url: (0, api_v1_helpers_1.fullUrl)('campaign', campaign.image),
            available_time_starts: (0, api_v1_helpers_1.formatTimeOnly)(campaign.start_time),
            available_time_ends: (0, api_v1_helpers_1.formatTimeOnly)(campaign.end_time),
            stores: stores.map((s) => (0, api_v1_helpers_1.formatStoreForApi)(s, lat, lng)),
        });
    }
    async getItemCampaigns(moduleHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const today = new Date();
        const rows = await this.prisma.item_campaigns.findMany({
            where: {
                status: 1,
                ...(modId ? { module_id: modId } : {}),
                OR: [{ end_date: null }, { end_date: { gte: today } }],
            },
            orderBy: { id: 'desc' },
        });
        return rows.map((c) => ({
            ...c,
            price: Number(c.price || 0),
            discount: Number(c.discount || 0),
            image_full_url: (0, api_v1_helpers_1.fullUrl)('campaign', c.image),
            available_time_starts: (0, api_v1_helpers_1.formatTimeOnly)(c.start_time),
            available_time_ends: (0, api_v1_helpers_1.formatTimeOnly)(c.end_time),
        }));
    }
    async getFlashSales(moduleHeader, zoneHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const now = new Date();
        const sale = await this.prisma.flash_sales.findFirst({
            where: {
                is_publish: 1,
                ...(modId ? { module_id: modId } : {}),
                start_date: { lte: now },
                end_date: { gte: now },
            },
            orderBy: { id: 'desc' },
        });
        if (!sale)
            return null;
        const fsItems = await this.prisma.flash_sale_items.findMany({
            where: { flash_sale_id: sale.id, status: 1, available_stock: { gt: 0 } },
        });
        const itemIds = fsItems.map((f) => f.item_id);
        const items = itemIds.length ? await this.prisma.items.findMany({ where: { id: { in: itemIds } } }) : [];
        const itemMap = new Map(items.map((i) => [String(i.id), (0, api_v1_helpers_1.formatItemForApi)(i)]));
        return {
            ...sale,
            active_products: fsItems.map((fi) => ({ ...fi, item: itemMap.get(String(fi.item_id)) || null })),
        };
    }
    async getFlashSaleItems(flashSaleId, moduleHeader, limit = '50', offset = '1', res) {
        if (!flashSaleId)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('flash_sale_id', 'The flash sale id field is required.'));
        const sale = await this.prisma.flash_sales.findUnique({ where: { id: BigInt(flashSaleId) } });
        if (!sale)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('flash_sale', 'Not found'));
        const take = Math.min(100, Math.max(1, Number(limit) || 50));
        const page = Math.max(1, Number(offset) || 1);
        const where = { flash_sale_id: sale.id, status: 1, available_stock: { gt: 0 } };
        const [total_size, rows] = await Promise.all([
            this.prisma.flash_sale_items.count({ where }),
            this.prisma.flash_sale_items.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
        ]);
        const itemIds = rows.map((r) => r.item_id);
        const items = itemIds.length ? await this.prisma.items.findMany({ where: { id: { in: itemIds } } }) : [];
        const itemMap = new Map(items.map((i) => [String(i.id), (0, api_v1_helpers_1.formatItemForApi)(i)]));
        return res.status(200).json({
            total_size,
            limit: take,
            offset: page,
            flash_sale: sale,
            products: rows.map((r) => ({ ...r, item: itemMap.get(String(r.item_id)) || null })),
        });
    }
    async getAdvertisements(moduleHeader, zoneHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        const today = new Date();
        const ads = await this.prisma.advertisements.findMany({
            where: {
                status: 'approved',
                ...(modId ? { module_id: modId } : {}),
                end_date: { gte: today },
            },
            orderBy: [{ priority: 'asc' }, { id: 'desc' }],
        });
        const storeIds = [...new Set(ads.map((a) => a.store_id))];
        const stores = storeIds.length
            ? await this.prisma.stores.findMany({
                where: { id: { in: storeIds }, ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}) },
            })
            : [];
        const storeMap = new Map(stores.map((s) => [String(s.id), (0, api_v1_helpers_1.formatStoreForApi)(s)]));
        return ads
            .filter((a) => !zoneIds.length || storeMap.has(String(a.store_id)))
            .map((a) => ({
            ...a,
            cover_image_full_url: (0, api_v1_helpers_1.fullUrl)('advertisement', a.cover_image),
            profile_image_full_url: (0, api_v1_helpers_1.fullUrl)('advertisement', a.profile_image),
            video_attachment_full_url: (0, api_v1_helpers_1.fullUrl)('advertisement', a.video_attachment),
            store: storeMap.get(String(a.store_id)) || null,
            average_rating: 0,
            reviews_comments_count: 0,
        }));
    }
    async getParcelCategories(moduleHeader) {
        const modId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const rows = await this.prisma.parcel_categories.findMany({
            where: { status: 1, ...(modId ? { module_id: modId } : {}) },
            orderBy: { id: 'asc' },
        });
        return rows.map((p) => ({ ...p, image_full_url: (0, api_v1_helpers_1.fullUrl)('parcel_category', p.image) }));
    }
};
exports.CatalogV1Controller = CatalogV1Controller;
__decorate([
    (0, common_1.Get)('get-combined-data'),
    __param(0, (0, common_1.Headers)('zoneid')),
    __param(1, (0, common_1.Headers)('moduleid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('list_type')),
    __param(5, (0, common_1.Query)('data_type')),
    __param(6, (0, common_1.Query)('name')),
    __param(7, (0, common_1.Query)('category_ids')),
    __param(8, (0, common_1.Query)('brand_ids')),
    __param(9, (0, common_1.Query)('min_price')),
    __param(10, (0, common_1.Query)('max_price')),
    __param(11, (0, common_1.Query)('rating_count')),
    __param(12, (0, common_1.Query)('limit')),
    __param(13, (0, common_1.Query)('offset')),
    __param(14, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, Object, String, String, String, String, String, String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getCombinedData", null);
__decorate([
    (0, common_1.Get)('categories'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getCategories", null);
__decorate([
    (0, common_1.Get)('categories/childes/:category_id'),
    __param(0, (0, common_1.Param)('category_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getChildes", null);
__decorate([
    (0, common_1.Get)('categories/items/list'),
    __param(0, (0, common_1.Query)('category_ids')),
    __param(1, (0, common_1.Headers)('moduleid')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getCategoryItemsList", null);
__decorate([
    (0, common_1.Get)('categories/stores/list'),
    __param(0, (0, common_1.Query)('category_ids')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Query)('limit')),
    __param(5, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getCategoryStoresList", null);
__decorate([
    (0, common_1.Get)('categories/featured/items'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getFeaturedCategoryItems", null);
__decorate([
    (0, common_1.Get)('categories/popular'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getPopularCategories", null);
__decorate([
    (0, common_1.Get)('categories/items/:category_id/all'),
    __param(0, (0, common_1.Param)('category_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getAllCategoryItems", null);
__decorate([
    (0, common_1.Get)('categories/items/:category_id'),
    __param(0, (0, common_1.Param)('category_id')),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getCategoryItems", null);
__decorate([
    (0, common_1.Get)('categories/stores/:category_id'),
    __param(0, (0, common_1.Param)('category_id')),
    __param(1, (0, common_1.Headers)('latitude')),
    __param(2, (0, common_1.Headers)('longitude')),
    __param(3, (0, common_1.Query)('limit')),
    __param(4, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getCategoryStores", null);
__decorate([
    (0, common_1.Get)('common-condition'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getConditions", null);
__decorate([
    (0, common_1.Get)('common-condition/list'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getCommonConditionList", null);
__decorate([
    (0, common_1.Get)('common-condition/items/:condition_id'),
    __param(0, (0, common_1.Param)('condition_id')),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getConditionProducts", null);
__decorate([
    (0, common_1.Get)('brand'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getBrands", null);
__decorate([
    (0, common_1.Get)('brand/items/:brand_id'),
    __param(0, (0, common_1.Param)('brand_id')),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getBrandItems", null);
__decorate([
    (0, common_1.Get)('banners'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Query)('featured')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getBanners", null);
__decorate([
    (0, common_1.Get)('banners/:store_id'),
    __param(0, (0, common_1.Param)('store_id')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getStoreBanners", null);
__decorate([
    (0, common_1.Get)('other-banners'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getOtherBanners", null);
__decorate([
    (0, common_1.Get)('other-banners/video-content'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getVideoContent", null);
__decorate([
    (0, common_1.Get)('other-banners/why-choose'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getWhyChoose", null);
__decorate([
    (0, common_1.Get)('campaigns/basic'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getBasicCampaigns", null);
__decorate([
    (0, common_1.Get)('campaigns/basic-campaign-details'),
    __param(0, (0, common_1.Query)('basic_campaign_id')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('latitude')),
    __param(3, (0, common_1.Headers)('longitude')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getBasicCampaignDetails", null);
__decorate([
    (0, common_1.Get)('campaigns/item'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getItemCampaigns", null);
__decorate([
    (0, common_1.Get)('flash-sales'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getFlashSales", null);
__decorate([
    (0, common_1.Get)('flash-sales/items'),
    __param(0, (0, common_1.Query)('flash_sale_id')),
    __param(1, (0, common_1.Headers)('moduleid')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getFlashSaleItems", null);
__decorate([
    (0, common_1.Get)('advertisement/list'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __param(1, (0, common_1.Headers)('zoneid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getAdvertisements", null);
__decorate([
    (0, common_1.Get)('parcel-category'),
    __param(0, (0, common_1.Headers)('moduleid')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogV1Controller.prototype, "getParcelCategories", null);
exports.CatalogV1Controller = CatalogV1Controller = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CatalogV1Controller);
//# sourceMappingURL=catalog-v1.controller.js.map