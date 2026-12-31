import { Controller, Get, Headers, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  apiError,
  formatItemForApi,
  formatStoreForApi,
  formatTimeOnly,
  fullUrl,
  parseJson,
  parseModuleId,
  parseZoneIds,
} from '../common/api-v1.helpers';

/**
 * Full Laravel parity for:
 * - SearchController (get-combined-data)
 * - BannerController (banners, banners/:store_id)
 * - OtherBannerController (other-banners, video-content, why-choose)
 * - CategoryController (categories, childes, items/list, stores/list, items/:id, items/:id/all, stores/:id, featured/items, popular)
 * - CommonConditionController (common-condition, common-condition/list, common-condition/items/:id)
 * - BrandController (brand, brand/items/:id)
 * - CampaignController (campaigns/basic, campaigns/basic-campaign-details, campaigns/item)
 * - FlashSaleController (flash-sales, flash-sales/items)
 * - ParcelCategoryController (parcel-category)
 * - AdvertisementController (advertisement/list)
 */
@Controller('v1')
export class CatalogV1Controller {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== COMBINED SEARCH (SearchController) ====================
  @Get('get-combined-data')
  async getCombinedData(
    @Headers('zoneid') zoneHeader?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('list_type') listType?: string,
    @Query('data_type') dataType = 'all',
    @Query('name') name?: string,
    @Query('category_ids') categoryIdsRaw?: string,
    @Query('brand_ids') brandIdsRaw?: string,
    @Query('min_price') minPrice?: string,
    @Query('max_price') maxPrice?: string,
    @Query('rating_count') ratingCount?: string,
    @Query('limit') limit = '10',
    @Query('offset') offset = '1',
    @Res() res?: Response,
  ) {
    if (!['item', 'store'].includes(listType || '')) {
      return res!.status(403).json(apiError('list_type', 'list_type must be item or store.'));
    }
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) return res!.status(403).json(apiError('zoneId', 'Zone id is required'));

    const modId = parseModuleId(moduleHeader);
    const take = Math.min(100, Math.max(1, Number(limit) || 10));
    const page = Math.max(1, Number(offset) || 1);

    const storesInZone = await this.prisma.stores.findMany({
      where: { status: 1, zone_id: { in: zoneIds }, ...(modId ? { module_id: modId } : {}) },
      select: { id: true },
    });
    const zoneStoreIds = storesInZone.map((s) => s.id);

    if (listType === 'item') {
      const catIds = parseJson<any[]>(categoryIdsRaw, [])
        .filter((x) => /^\d+$/.test(String(x)))
        .map((x) => BigInt(x));
      const brandIds = parseJson<any[]>(brandIdsRaw, [])
        .filter((x) => /^\d+$/.test(String(x)))
        .map((x) => BigInt(x));

      let brandItemIds: bigint[] | undefined;
      if (brandIds.length) {
        const bDetails = await this.prisma.ecommerce_item_details.findMany({
          where: { brand_id: { in: brandIds } },
          select: { item_id: true },
        });
        brandItemIds = bDetails.map((d) => d.item_id).filter((x): x is bigint => x !== null);
      }

      const where: any = {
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
      return res!.status(200).json({
        total_size,
        limit: take,
        offset: page,
        products: rows.map((r) => formatItemForApi(r)),
        categories: [],
      });
    }

    // list_type === 'store'
    const storeWhere: any = {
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
    return res!.status(200).json({
      total_size,
      limit: take,
      offset: page,
      stores: sRows.map((s) => formatStoreForApi(s, lat, lng)),
    });
  }

  // ==================== CATEGORIES (CategoryController) ====================
  @Get('categories')
  async getCategories(
    @Headers('moduleid') moduleHeader?: string,
    @Query('search') search?: string,
  ) {
    const modId = parseModuleId(moduleHeader);
    const cats = await this.prisma.categories.findMany({
      where: {
        status: 1,
        parent_id: 0,
        ...(modId ? { module_id: modId } : {}),
        ...(search?.trim() ? { name: { contains: search.trim(), mode: 'insensitive' } } : {}),
      },
      orderBy: [{ priority: 'desc' }, { id: 'asc' }],
    });
    return cats.map((c) => ({ ...c, image_full_url: fullUrl('category', c.image) }));
  }

  @Get('categories/childes/:category_id')
  async getChildes(@Param('category_id') categoryId: string) {
    const rows = await this.prisma.categories.findMany({
      where: { parent_id: Number(categoryId), status: 1 },
      orderBy: [{ priority: 'desc' }, { id: 'asc' }],
    });
    return rows.map((c) => ({ ...c, image_full_url: fullUrl('category', c.image) }));
  }

  @Get('categories/items/list')
  async getCategoryItemsList(
    @Query('category_ids') catIdsRaw?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const catIds = parseJson<any[]>(catIdsRaw, [])
      .filter((x) => /^\d+$/.test(String(x)))
      .map((x) => BigInt(x));
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
    const where: any = {
      status: 1,
      ...(modId ? { module_id: modId } : {}),
      ...(catIds.length ? { category_id: { in: catIds } } : {}),
    };
    const [total_size, rows] = await Promise.all([
      this.prisma.items.count({ where }),
      this.prisma.items.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
    ]);
    return { total_size, limit: take, offset: page, products: rows.map((r) => formatItemForApi(r)) };
  }

  @Get('categories/stores/list')
  async getCategoryStoresList(
    @Query('category_ids') catIdsRaw?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const catIds = parseJson<any[]>(catIdsRaw, [])
      .filter((x) => /^\d+$/.test(String(x)))
      .map((x) => BigInt(x));
    const zoneIds = parseZoneIds(zoneHeader);
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const itemStores = await this.prisma.items.findMany({
      where: { status: 1, ...(catIds.length ? { category_id: { in: catIds } } : {}) },
      select: { store_id: true },
      distinct: ['store_id'],
    });
    const ids = itemStores.map((x) => x.store_id);
    const where: any = { id: { in: ids }, status: 1, ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}) };
    const [total_size, rows] = ids.length
      ? await Promise.all([
          this.prisma.stores.count({ where }),
          this.prisma.stores.findMany({ where, skip: (page - 1) * take, take }),
        ])
      : [0, []];
    const lat = latHeader ? Number(latHeader) : undefined;
    const lng = lngHeader ? Number(lngHeader) : undefined;
    return { total_size, limit: take, offset: page, stores: rows.map((s) => formatStoreForApi(s, lat, lng)) };
  }

  @Get('categories/featured/items')
  async getFeaturedCategoryItems(@Headers('moduleid') moduleHeader?: string) {
    const modId = parseModuleId(moduleHeader);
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
      categories: cats.map((c) => ({ ...c, image_full_url: fullUrl('category', c.image) })),
      products: products.map((p) => formatItemForApi(p)),
    };
  }

  @Get('categories/popular')
  async getPopularCategories(@Headers('moduleid') moduleHeader?: string) {
    const modId = parseModuleId(moduleHeader);
    const rows = await this.prisma.categories.findMany({
      where: { status: 1, ...(modId ? { module_id: modId } : {}) },
      orderBy: [{ priority: 'desc' }, { featured: 'desc' }],
      take: 20,
    });
    return rows.map((c) => ({ ...c, image_full_url: fullUrl('category', c.image) }));
  }

  @Get('categories/items/:category_id/all')
  async getAllCategoryItems(@Param('category_id') categoryId: string) {
    const rows = await this.prisma.items.findMany({
      where: { category_id: BigInt(categoryId), status: 1 },
      orderBy: { id: 'desc' },
    });
    return rows.map((r) => formatItemForApi(r));
  }

  @Get('categories/items/:category_id')
  async getCategoryItems(
    @Param('category_id') categoryId: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where = { category_id: BigInt(categoryId), status: 1 };
    const [total_size, rows] = await Promise.all([
      this.prisma.items.count({ where }),
      this.prisma.items.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
    ]);
    return { total_size, limit: take, offset: page, products: rows.map((r) => formatItemForApi(r)) };
  }

  @Get('categories/stores/:category_id')
  async getCategoryStores(
    @Param('category_id') categoryId: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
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
    return { total_size: ids.length, limit: take, offset: page, stores: rows.map((s) => formatStoreForApi(s, lat, lng)) };
  }

  // ==================== COMMON CONDITIONS (CommonConditionController) ====================
  @Get('common-condition')
  async getConditions(@Query('search') search?: string) {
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

  @Get('common-condition/list')
  async getCommonConditionList() {
    return this.prisma.common_conditions.findMany({
      where: { status: 1 },
      select: { id: true, name: true },
    });
  }

  @Get('common-condition/items/:condition_id')
  async getConditionProducts(
    @Param('condition_id') condId: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const details = await this.prisma.pharmacy_item_details.findMany({
      where: { common_condition_id: BigInt(condId) },
      select: { item_id: true },
    });
    const itemIds = details.map((d) => d.item_id).filter((x): x is bigint => x !== null);
    const rows = itemIds.length
      ? await this.prisma.items.findMany({
          where: { id: { in: itemIds }, status: 1 },
          skip: (page - 1) * take,
          take,
          orderBy: { id: 'desc' },
        })
      : [];
    return { total_size: itemIds.length, limit: take, offset: page, products: rows.map((r) => formatItemForApi(r)) };
  }

  // ==================== BRANDS (BrandController) ====================
  @Get('brand')
  async getBrands(@Query('search') search?: string) {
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
      image_full_url: fullUrl('brand', b.image),
      items_count: cMap.get(String(b.id)) ?? 0,
    }));
  }

  @Get('brand/items/:brand_id')
  async getBrandItems(
    @Param('brand_id') brandId: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const details = await this.prisma.ecommerce_item_details.findMany({
      where: { brand_id: BigInt(brandId) },
      select: { item_id: true },
    });
    const itemIds = details.map((d) => d.item_id).filter((x): x is bigint => x !== null);
    const rows = itemIds.length
      ? await this.prisma.items.findMany({
          where: { id: { in: itemIds }, status: 1 },
          skip: (page - 1) * take,
          take,
          orderBy: { id: 'desc' },
        })
      : [];
    return { total_size: itemIds.length, limit: take, offset: page, products: rows.map((r) => formatItemForApi(r)) };
  }

  // ==================== BANNERS (BannerController) ====================
  @Get('banners')
  async getBanners(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('featured') featured?: string,
    @Res() res?: Response,
  ) {
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) return res!.status(403).json(apiError('zoneId', 'Zone id is required'));
    const modId = parseModuleId(moduleHeader);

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

    return res!.status(200).json({
      campaigns: campaigns.map((c) => ({
        ...c,
        image_full_url: fullUrl('campaign', c.image),
        available_time_starts: formatTimeOnly(c.start_time),
        available_time_ends: formatTimeOnly(c.end_time),
      })),
      banners: banners.map((b) => ({
        ...b,
        image_full_url: fullUrl('banner', b.image),
      })),
    });
  }

  @Get('banners/:store_id')
  async getStoreBanners(
    @Param('store_id') storeId: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Res() res?: Response,
  ) {
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) return res!.status(403).json(apiError('zoneId', 'Zone id is required'));
    const modId = parseModuleId(moduleHeader);
    const rows = await this.prisma.banners.findMany({
      where: {
        status: 1,
        zone_id: { in: zoneIds },
        ...(modId ? { module_id: modId } : {}),
        data: storeId,
      },
      orderBy: { id: 'desc' },
    });
    return res!.status(200).json(rows.map((b) => ({ ...b, image_full_url: fullUrl('banner', b.image) })));
  }

  // ==================== OTHER BANNERS (OtherBannerController) ====================
  @Get('other-banners')
  async getOtherBanners(@Headers('moduleid') moduleHeader?: string) {
    const modId = parseModuleId(moduleHeader);
    const [mod, rows] = await Promise.all([
      modId ? this.prisma.modules.findUnique({ where: { id: modId } }) : Promise.resolve(null),
      this.prisma.module_wise_banners.findMany({
        where: { status: 1, type: 'promotional_banner', ...(modId ? { module_id: modId } : {}) },
      }),
    ]);
    if (mod?.module_type === 'parcel') {
      return {
        banners: rows.map((b) => ({ ...b, value_full_url: fullUrl('promotional_banner', b.value) })),
      };
    }
    const out: Record<string, any> = {};
    for (const b of rows) {
      if (!b.key) continue;
      out[b.key] = b.value;
      out[`${b.key}_full_url`] = fullUrl('promotional_banner', b.value);
    }
    return Object.keys(out).length ? out : null;
  }

  @Get('other-banners/video-content')
  async getVideoContent(@Headers('moduleid') moduleHeader?: string) {
    const modId = parseModuleId(moduleHeader);
    const rows = await this.prisma.module_wise_banners.findMany({
      where: { status: 1, type: 'video_banner_content', ...(modId ? { module_id: modId } : {}) },
    });
    const mainKeys = ['section_title', 'banner_type', 'banner_video', 'banner_image', 'banner_video_content'];
    const contentKeys = ['content1_title', 'content1_subtitle', 'content2_title', 'content2_subtitle', 'content3_title', 'content3_subtitle'];
    const out: Record<string, any> = {
      banner_contents: rows.filter((r) => r.key && contentKeys.includes(r.key)),
    };
    for (const r of rows.filter((x) => x.key && mainKeys.includes(x.key))) {
      const k = r.key!;
      out[k] = r.value;
      if (k === 'banner_video_content') out[`${k}_full_url`] = fullUrl('promotional_banner/video', r.value);
      if (k === 'banner_image') out[`${k}_full_url`] = fullUrl('promotional_banner', r.value);
    }
    return out;
  }

  @Get('other-banners/why-choose')
  async getWhyChoose(@Headers('moduleid') moduleHeader?: string) {
    const modId = parseModuleId(moduleHeader);
    const banners = await this.prisma.module_wise_why_chooses.findMany({
      where: { status: 1, ...(modId ? { module_id: modId } : {}) },
    });
    return {
      banners: banners.map((b) => ({ ...b, image_full_url: fullUrl('why_choose', b.image) })),
    };
  }

  // ==================== CAMPAIGNS (CampaignController) ====================
  @Get('campaigns/basic')
  async getBasicCampaigns(@Headers('moduleid') moduleHeader?: string) {
    const modId = parseModuleId(moduleHeader);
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
      image_full_url: fullUrl('campaign', c.image),
      available_time_starts: formatTimeOnly(c.start_time),
      available_time_ends: formatTimeOnly(c.end_time),
    }));
  }

  @Get('campaigns/basic-campaign-details')
  async getBasicCampaignDetails(
    @Query('basic_campaign_id') id?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Res() res?: Response,
  ) {
    if (!id) return res!.status(403).json(apiError('basic_campaign_id', 'The basic campaign id field is required.'));
    const cid = BigInt(id);
    const campaign = await this.prisma.campaigns.findUnique({ where: { id: cid } });
    if (!campaign) return res!.status(200).json([]);

    const zoneIds = parseZoneIds(zoneHeader);
    const pivotRows: Array<{ store_id: bigint }> = await this.prisma.$queryRaw`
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

    return res!.status(200).json({
      ...campaign,
      image_full_url: fullUrl('campaign', campaign.image),
      available_time_starts: formatTimeOnly(campaign.start_time),
      available_time_ends: formatTimeOnly(campaign.end_time),
      stores: stores.map((s) => formatStoreForApi(s, lat, lng)),
    });
  }

  @Get('campaigns/item')
  async getItemCampaigns(@Headers('moduleid') moduleHeader?: string) {
    const modId = parseModuleId(moduleHeader);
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
      image_full_url: fullUrl('campaign', c.image),
      available_time_starts: formatTimeOnly(c.start_time),
      available_time_ends: formatTimeOnly(c.end_time),
    }));
  }

  // ==================== FLASH SALES (FlashSaleController) ====================
  @Get('flash-sales')
  async getFlashSales(@Headers('moduleid') moduleHeader?: string, @Headers('zoneid') zoneHeader?: string) {
    const modId = parseModuleId(moduleHeader);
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
    if (!sale) return null;

    const fsItems = await this.prisma.flash_sale_items.findMany({
      where: { flash_sale_id: sale.id, status: 1, available_stock: { gt: 0 } },
    });
    const itemIds = fsItems.map((f) => f.item_id);
    const items = itemIds.length ? await this.prisma.items.findMany({ where: { id: { in: itemIds } } }) : [];
    const itemMap = new Map(items.map((i) => [String(i.id), formatItemForApi(i)]));
    return {
      ...sale,
      active_products: fsItems.map((fi) => ({ ...fi, item: itemMap.get(String(fi.item_id)) || null })),
    };
  }

  @Get('flash-sales/items')
  async getFlashSaleItems(
    @Query('flash_sale_id') flashSaleId?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Query('limit') limit = '50',
    @Query('offset') offset = '1',
    @Res() res?: Response,
  ) {
    if (!flashSaleId) return res!.status(403).json(apiError('flash_sale_id', 'The flash sale id field is required.'));
    const sale = await this.prisma.flash_sales.findUnique({ where: { id: BigInt(flashSaleId) } });
    if (!sale) return res!.status(403).json(apiError('flash_sale', 'Not found'));

    const take = Math.min(100, Math.max(1, Number(limit) || 50));
    const page = Math.max(1, Number(offset) || 1);
    const where = { flash_sale_id: sale.id, status: 1, available_stock: { gt: 0 } };
    const [total_size, rows] = await Promise.all([
      this.prisma.flash_sale_items.count({ where }),
      this.prisma.flash_sale_items.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
    ]);
    const itemIds = rows.map((r) => r.item_id);
    const items = itemIds.length ? await this.prisma.items.findMany({ where: { id: { in: itemIds } } }) : [];
    const itemMap = new Map(items.map((i) => [String(i.id), formatItemForApi(i)]));

    return res!.status(200).json({
      total_size,
      limit: take,
      offset: page,
      flash_sale: sale,
      products: rows.map((r) => ({ ...r, item: itemMap.get(String(r.item_id)) || null })),
    });
  }

  // ==================== ADVERTISEMENT & PARCEL ====================
  @Get('advertisement/list')
  async getAdvertisements(@Headers('moduleid') moduleHeader?: string, @Headers('zoneid') zoneHeader?: string) {
    const modId = parseModuleId(moduleHeader);
    const zoneIds = parseZoneIds(zoneHeader);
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
    const storeMap = new Map(stores.map((s) => [String(s.id), formatStoreForApi(s)]));

    return ads
      .filter((a) => !zoneIds.length || storeMap.has(String(a.store_id)))
      .map((a) => ({
        ...a,
        cover_image_full_url: fullUrl('advertisement', a.cover_image),
        profile_image_full_url: fullUrl('advertisement', a.profile_image),
        video_attachment_full_url: fullUrl('advertisement', a.video_attachment),
        store: storeMap.get(String(a.store_id)) || null,
        average_rating: 0,
        reviews_comments_count: 0,
      }));
  }

  @Get('parcel-category')
  async getParcelCategories(@Headers('moduleid') moduleHeader?: string) {
    const modId = parseModuleId(moduleHeader);
    const rows = await this.prisma.parcel_categories.findMany({
      where: { status: 1, ...(modId ? { module_id: modId } : {}) },
      orderBy: { id: 'asc' },
    });
    return rows.map((p) => ({ ...p, image_full_url: fullUrl('parcel_category', p.image) }));
  }
}
