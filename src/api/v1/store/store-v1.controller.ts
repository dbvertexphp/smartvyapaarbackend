import { Controller, Get, Headers, NotFoundException, Param, Query } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  formatItemForApi,
  formatStoreForApi,
  fullUrl,
  parseModuleId,
  parseZoneIds,
} from '../common/api-v1.helpers';

/**
 * Full Laravel parity for StoreController (all 12 routes):
 * - GET /v1/stores/details/:id
 * - GET /v1/stores/get-stores/:filter_data
 * - GET /v1/stores/latest
 * - GET /v1/stores/popular
 * - GET /v1/stores/recommended
 * - GET /v1/stores/discounted
 * - GET /v1/stores/top-rated
 * - GET /v1/stores/popular-items/:id
 * - GET /v1/stores/reviews
 * - GET /v1/stores/search
 * - GET /v1/stores/get-data
 * - GET /v1/stores/top-offer-near-me
 */
@Controller('v1/stores')
export class StoreV1Controller {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(moduleId?: bigint, zoneIds?: bigint[]) {
    return {
      status: 1,
      ...(moduleId ? { module_id: moduleId } : {}),
      ...(zoneIds?.length ? { zone_id: { in: zoneIds } } : {}),
    };
  }

  private sortAndFormat(stores: any[], latHeader?: string, lngHeader?: string, sortByDistance = false) {
    const lat = latHeader ? Number(latHeader) : undefined;
    const lng = lngHeader ? Number(lngHeader) : undefined;
    const formatted = stores.map((s) => formatStoreForApi(s, lat, lng));
    if (sortByDistance) {
      formatted.sort((a, b) => (a.distance ?? 99999999) - (b.distance ?? 99999999));
    }
    return formatted;
  }

  @Get('get-stores/:filter_data')
  async getStores(
    @Param('filter_data') filterData: string,
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where: any = this.buildWhere(parseModuleId(moduleHeader), parseZoneIds(zoneHeader));
    if (filterData === 'delivery') where.delivery = 1;
    if (filterData === 'take_away') where.take_away = 1;
    const orderBy: any =
      filterData === 'popular' || filterData === 'top_rated'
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

  @Get('latest')
  async getLatest(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where = this.buildWhere(parseModuleId(moduleHeader), parseZoneIds(zoneHeader));
    const [total_size, rows] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { created_at: 'desc' } }),
    ]);
    return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
  }

  @Get('popular')
  async getPopular(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where = this.buildWhere(parseModuleId(moduleHeader), parseZoneIds(zoneHeader));
    const [total_size, rows] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
    ]);
    return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
  }

  @Get('recommended')
  async getRecommended(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where = { ...this.buildWhere(parseModuleId(moduleHeader), parseZoneIds(zoneHeader)), featured: 1 };
    const [total_size, rows] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
    ]);
    return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
  }

  @Get('discounted')
  async getDiscounted(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const discounts = await this.prisma.discounts.findMany({ select: { store_id: true } });
    const discStoreIds = [...new Set(discounts.map((d) => d.store_id))];
    const where: any = {
      ...this.buildWhere(parseModuleId(moduleHeader), parseZoneIds(zoneHeader)),
      ...(discStoreIds.length ? { id: { in: discStoreIds } } : {}),
    };
    const [total_size, rows] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
    ]);
    return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
  }

  @Get('top-rated')
  async getTopRated(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    return this.getPopular(moduleHeader, zoneHeader, latHeader, lngHeader, limit, offset);
  }

  @Get('top-offer-near-me')
  async getTopOfferNearMe(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where = this.buildWhere(parseModuleId(moduleHeader), parseZoneIds(zoneHeader));
    const [total_size, rows] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
    ]);
    return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader, true) };
  }

  @Get('get-data')
  async getCombinedStoreData(
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('filter_data') filterData = 'all',
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    return this.getStores(filterData, moduleHeader, zoneHeader, latHeader, lngHeader, limit, offset);
  }

  @Get('search')
  async search(
    @Query('name') name = '',
    @Headers('moduleid') moduleHeader?: string,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where: any = {
      ...this.buildWhere(parseModuleId(moduleHeader), parseZoneIds(zoneHeader)),
      ...(name.trim() ? { name: { contains: name.trim(), mode: 'insensitive' } } : {}),
    };
    const [total_size, rows] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({ where, skip: (page - 1) * take, take, orderBy: { order_count: 'desc' } }),
    ]);
    return { total_size, limit: take, offset: page, stores: this.sortAndFormat(rows, latHeader, lngHeader) };
  }

  @Get('details/:id')
  async getDetails(
    @Param('id') id: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
  ) {
    const store = await this.prisma.stores.findUnique({ where: { id: BigInt(id) } });
    if (!store) throw new NotFoundException('Store not found');
    const [items_count, schedules, discount] = await Promise.all([
      this.prisma.items.count({ where: { store_id: store.id, status: 1 } }),
      this.prisma.store_schedule.findMany({ where: { store_id: store.id }, orderBy: { day: 'asc' } }),
      this.prisma.discounts.findFirst({ where: { store_id: store.id } }),
    ]);
    const lat = latHeader ? Number(latHeader) : undefined;
    const lng = lngHeader ? Number(lngHeader) : undefined;
    return {
      ...formatStoreForApi(store, lat, lng),
      items_count,
      schedules,
      discount: discount || null,
    };
  }

  @Get('popular-items/:id')
  async getPopularItems(@Param('id') id: string) {
    const items = await this.prisma.items.findMany({
      where: { store_id: BigInt(id), status: 1 },
      orderBy: { order_count: 'desc' },
      take: 20,
    });
    return items.map((it) => formatItemForApi(it));
  }

  @Get('reviews')
  async getReviews(
    @Query('store_id') storeId: string,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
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
    const uMap = new Map(users.map((u) => [String(u.id), { ...u, image_full_url: fullUrl('profile', u.image) }]));
    const iMap = new Map(items.map((i) => [String(i.id), { ...i, image_full_url: fullUrl('product', i.image) }]));
    return rows.map((r) => ({
      ...r,
      customer: uMap.get(String(r.user_id)) || null,
      item: iMap.get(String(r.item_id)) || null,
    }));
  }
}
