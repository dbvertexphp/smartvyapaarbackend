import {
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
import { UserAuthGuard } from '../../../user/auth/V1/user-auth.guard';
import {
  apiError,
  formatItemForApi,
  formatStoreForApi,
  fullUrl,
  parseJson,
  parseModuleId,
  parseZoneIds,
} from '../common/api-v1.helpers';

@Controller('v1')
export class ItemV1Controller {
  constructor(private readonly prisma: PrismaService) {}

  private async getZoneStoreIds(
    zoneHeader?: string,
    moduleId?: bigint,
  ): Promise<bigint[] | undefined> {
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) return undefined;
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

  private async enrichItems(items: any[]) {
    if (!items.length) return [];
    const storeIds = [...new Set(items.map((i) => i.store_id).filter(Boolean))];
    const unitIds = [
      ...new Set(
        items.map((i) => i.unit_id).filter((x): x is bigint => x !== null),
      ),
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
    return items.map((it) =>
      formatItemForApi(
        it,
        storeMap.get(String(it.store_id)),
        it.unit_id ? unitMap.get(String(it.unit_id)) : undefined,
        modMap.get(String(it.module_id)),
      ),
    );
  }

  private buildBaseWhere(
    moduleId?: bigint,
    storeId?: string,
    categoryId?: string,
    type?: string,
    zoneStoreIds?: bigint[],
  ) {
    const where: any = { status: 1, is_approved: 1 };
    if (moduleId) where.module_id = moduleId;
    if (storeId && /^\d+$/.test(storeId)) where.store_id = BigInt(storeId);
    else if (zoneStoreIds) where.store_id = { in: zoneStoreIds };
    if (categoryId && /^\d+$/.test(categoryId) && Number(categoryId) > 0)
      where.category_id = BigInt(categoryId);
    if (type === 'veg') where.veg = 1;
    else if (type === 'non_veg') where.veg = 0;
    return where;
  }

  // ==================== METADATA LISTS ====================
  @Get('item/get-generic-name-list')
  async getGenericNameList() {
    const rows = await this.prisma.generic_names.findMany({
      select: { generic_name: true },
    });
    return rows.map((r) => r.generic_name);
  }

  @Get('item/get-allergy-name-list')
  async getAllergyNameList() {
    const rows = await this.prisma.allergies.findMany({
      select: { allergy: true },
    });
    return rows.map((r) => r.allergy);
  }

  @Get('item/get-nutrition-name-list')
  async getNutritionNameList() {
    const rows = await this.prisma.nutritions.findMany({
      select: { nutrition: true },
    });
    return rows.map((r) => r.nutrition);
  }

  // ==================== ITEMS ENDPOINTS ====================
  @Get('items/test-json')
  testJson() {
    return { message: 'clean' };
  }

  @Get('items/latest')
  async getLatest(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('store_id') storeId?: string,
    @Query('category_id') categoryId?: string,
    @Query('type') type?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const where = this.buildBaseWhere(
      modId,
      storeId,
      categoryId,
      type,
      zStores,
    );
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

  @Get('items/new-arrival')
  async getNewArrival(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('type') type?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    return this.getLatest(
      moduleHeader,
      zoneHeader,
      undefined,
      undefined,
      type,
      limit,
      offset,
    );
  }

  @Get('items/popular')
  async getPopular(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('type') type?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const where = this.buildBaseWhere(
      modId,
      undefined,
      undefined,
      type,
      zStores,
    );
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

  @Get('items/most-reviewed')
  async getMostReviewed(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('type') type?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const where = this.buildBaseWhere(
      modId,
      undefined,
      undefined,
      type,
      zStores,
    );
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

  @Get('items/discounted')
  async getDiscounted(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('type') type?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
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

  @Get('items/set-menu')
  async getSetMenus(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
  ) {
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const rows = await this.prisma.items.findMany({
      where: this.buildBaseWhere(
        modId,
        undefined,
        undefined,
        undefined,
        zStores,
      ),
      orderBy: { id: 'desc' },
      take: 20,
    });
    return this.enrichItems(rows);
  }

  @Get('items/recommended')
  async getRecommended(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('store_id') storeId?: string,
    @Query('type') type?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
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

  @Get('items/basic')
  async getPopularBasicProducts(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('product_id') productId?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const basicDetails = await this.prisma.pharmacy_item_details.findMany({
      where: { is_basic: 1 },
      select: { item_id: true },
    });
    const basicIds = basicDetails
      .map((d) => d.item_id)
      .filter((x): x is bigint => x !== null);
    const where: any = {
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

  @Get('items/suggested')
  async getCartSuggestProducts(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('store_id') storeId?: string,
    @Query('limit') limit = '10',
  ) {
    const take = Math.min(50, Math.max(1, Number(limit) || 10));
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const where = this.buildBaseWhere(
      modId,
      storeId,
      undefined,
      undefined,
      zStores,
    );
    const rows = await this.prisma.items.findMany({
      where,
      take,
      orderBy: { order_count: 'desc' },
    });
    return this.enrichItems(rows);
  }

  @Get('items/common-conditions')
  async getStoreConditionProducts(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('store_id') storeId?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const condDetails = await this.prisma.pharmacy_item_details.findMany({
      where: { common_condition_id: { not: null } },
      select: { item_id: true },
    });
    const itemIds = condDetails
      .map((d) => d.item_id)
      .filter((x): x is bigint => x !== null);
    const where: any = {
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

  @Get('items/search')
  async search(
    @Query('name') name = '',
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('category_id') categoryId?: string,
    @Query('category_ids') categoryIdsRaw?: string,
    @Query('store_id') storeId?: string,
    @Query('type') type?: string,
    @Query('min_price') minPrice?: string,
    @Query('max_price') maxPrice?: string,
    @Query('rating_count') ratingCount?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const catIds = parseJson<any[]>(categoryIdsRaw, [])
      .filter((x) => /^\d+$/.test(String(x)))
      .map((x) => BigInt(x));

    const where: any = {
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
      ...new Set(
        rows.map((r) => r.category_id).filter((x): x is bigint => x !== null),
      ),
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

  @Get('items/search-suggestion')
  async searchSuggestion(
    @Query('name') name = '',
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
  ) {
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const [items, stores] = await Promise.all([
      this.prisma.items.findMany({
        where: {
          ...this.buildBaseWhere(
            modId,
            undefined,
            undefined,
            undefined,
            zStores,
          ),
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
        image_full_url: fullUrl('product', i.image),
      })),
      stores: stores.map((s) => ({
        ...s,
        logo_full_url: fullUrl('store', s.logo),
      })),
    };
  }

  @Get('items/item-or-store-search')
  async itemOrStoreSearch(
    @Query('name') name = '',
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
  ) {
    const modId = parseModuleId(moduleHeader);
    const zStores = await this.getZoneStoreIds(zoneHeader, modId);
    const [items, stores] = await Promise.all([
      this.prisma.items.findMany({
        where: {
          ...this.buildBaseWhere(
            modId,
            undefined,
            undefined,
            undefined,
            zStores,
          ),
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
      stores: stores.map((s) => formatStoreForApi(s)),
    };
  }

  @Get('items/get-products')
  async getProducts(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Query('store_id') storeId?: string,
    @Query('category_id') categoryId?: string,
    @Query('type') type?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    return this.getLatest(
      moduleHeader,
      zoneHeader,
      storeId,
      categoryId,
      type,
      limit,
      offset,
    );
  }

  @Get('items/details/:id')
  async getDetails(@Param('id') id: string) {
    const item = await this.prisma.items.findUnique({
      where: { id: BigInt(id) },
    });
    if (!item) throw new NotFoundException('Item not found');
    const [enriched] = await this.enrichItems([item]);
    const store = await this.prisma.stores.findUnique({
      where: { id: item.store_id },
    });
    return { ...enriched, store: store ? formatStoreForApi(store) : null };
  }

  @Get('items/related-items/:item_id')
  async getRelated(@Param('item_id') itemId: string) {
    const item = await this.prisma.items.findUnique({
      where: { id: BigInt(itemId) },
    });
    if (!item) return [];
    const rows = await this.prisma.items.findMany({
      where: { status: 1, category_id: item.category_id, NOT: { id: item.id } },
      take: 10,
      orderBy: { order_count: 'desc' },
    });
    return this.enrichItems(rows);
  }

  @Get('items/related-store-items/:item_id')
  async getRelatedStoreItems(@Param('item_id') itemId: string) {
    const item = await this.prisma.items.findUnique({
      where: { id: BigInt(itemId) },
    });
    if (!item) return [];
    const rows = await this.prisma.items.findMany({
      where: { status: 1, store_id: item.store_id, NOT: { id: item.id } },
      take: 10,
      orderBy: { order_count: 'desc' },
    });
    return this.enrichItems(rows);
  }

  @Get('items/reviews/:item_id')
  async getReviews(
    @Param('item_id') itemId: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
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
    const uMap = new Map(
      users.map((u) => [
        String(u.id),
        { ...u, image_full_url: fullUrl('profile', u.image) },
      ]),
    );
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

  @Get('items/rating/:item_id')
  async getRating(@Param('item_id') itemId: string) {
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

  @UseGuards(UserAuthGuard)
  @Post('items/reviews/submit')
  async submitReview(@Req() req: any, @Body() body: any, @Res() res: Response) {
    if (
      !body?.item_id ||
      !body?.order_id ||
      !body?.comment ||
      body?.rating === undefined
    ) {
      return res
        .status(403)
        .json(
          apiError(
            'validation',
            'item_id, order_id, comment, and rating are required.',
          ),
        );
    }
    const item = await this.prisma.items.findUnique({
      where: { id: BigInt(body.item_id) },
    });
    if (!item)
      return res.status(404).json(apiError('item_id', 'Item not found'));

    const dup = await this.prisma.reviews.findFirst({
      where: {
        item_id: item.id,
        user_id: BigInt(req.user.sub),
        order_id: BigInt(body.order_id),
      },
    });
    if (dup)
      return res.status(403).json(apiError('review', 'Already submitted'));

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
}
