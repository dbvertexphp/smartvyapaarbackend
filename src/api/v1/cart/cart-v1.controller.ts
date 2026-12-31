import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
import { UserAccessTokenService } from '../../../user/auth/V1/token/user-access-token.service';
import { UserAuthGuard } from '../../../user/auth/V1/user-auth.guard';
import {
  apiError,
  extractOptionalUserId,
  formatItemForApi,
  formatStoreForApi,
  parseJson,
  parseModuleId,
  parseZoneIds,
} from '../common/api-v1.helpers';

/**
 * Full Laravel parity for:
 * - CartController (get_carts, add_to_cart, update_cart, remove_cart_item, remove_cart)
 * - WishlistController (wish_list, add_to_wishlist, remove_from_wishlist)
 * - NotificationController (get_notifications)
 * - WalletController (transactions)
 * - LoyaltyPointController (transactions)
 * - CouponController (list, apply)
 * - CashBackController (list, getCashback)
 */
@Controller('v1')
export class CartV1Controller {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: UserAccessTokenService,
  ) {}

  private async formatCartRows(carts: any[]) {
    if (!carts.length) return [];
    const itemIds = [...new Set(carts.filter((c) => c.item_type !== 'App\\Models\\ItemCampaign').map((c) => c.item_id))];
    const campIds = [...new Set(carts.filter((c) => c.item_type === 'App\\Models\\ItemCampaign').map((c) => c.item_id))];
    const [items, camps] = await Promise.all([
      itemIds.length ? this.prisma.items.findMany({ where: { id: { in: itemIds } } }) : Promise.resolve([]),
      campIds.length ? this.prisma.item_campaigns.findMany({ where: { id: { in: campIds } } }) : Promise.resolve([]),
    ]);
    const itemMap = new Map(items.map((it) => [String(it.id), formatItemForApi(it)]));
    const campMap = new Map(camps.map((c) => [String(c.id), c]));

    return carts.map((c) => ({
      ...c,
      price: Number(c.price || 0),
      variation: parseJson(c.variation, []),
      add_on_ids: parseJson(c.add_on_ids, []),
      add_on_qtys: parseJson(c.add_on_qtys, []),
      item:
        c.item_type === 'App\\Models\\ItemCampaign'
          ? campMap.get(String(c.item_id)) || null
          : itemMap.get(String(c.item_id)) || null,
    }));
  }

  // ==================== CART (CartController) ====================
  @Get('customer/cart/list')
  async getCarts(
    @Req() req: any,
    @Query('guest_id') guestId?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Res() res?: Response,
  ) {
    const authUserId = await extractOptionalUserId(req, this.tokenService);
    if (!authUserId && !guestId) {
      return res!.status(403).json(apiError('guest_id', 'The guest id field is required.'));
    }
    const uid = authUserId ?? BigInt(guestId!);
    const moduleId = parseModuleId(moduleHeader);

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

    const grouped = new Map<string, any[]>();
    for (const c of rawCarts) {
      const k = String(c.item_id);
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k)!.push(c);
    }

    const removed_items: any[] = [];
    const adjusted_items: any[] = [];
    const surviving: any[] = [];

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
        if (otherIds.length) await this.prisma.carts.deleteMany({ where: { id: { in: otherIds } } });
        adjusted_items.push({
          item_id: Number(item.id),
          name: item.name,
          requested_quantity: totalRequested,
          available_stock: availableStock,
          message: `Only ${availableStock} ${availableStock > 1 ? 'items are' : 'item is'} remaining in stock for ${item.name}.`,
        });
      } else {
        first.quantity = totalRequested;
      }
      surviving.push(first);
    }

    const carts = await this.formatCartRows(surviving);
    return res!.status(200).json({ carts, removed_items, adjusted_items });
  }

  @Post('customer/cart/add')
  async addToCart(
    @Req() req: any,
    @Body() body: any,
    @Headers('moduleid') moduleHeader?: string,
    @Res() res?: Response,
  ) {
    const authUserId = await extractOptionalUserId(req, this.tokenService);
    if (!authUserId && !body?.guest_id) {
      return res!.status(403).json(apiError('guest_id', 'The guest id field is required.'));
    }
    if (!body?.item_id || body?.price === undefined || !body?.quantity || Number(body.quantity) < 1) {
      return res!.status(403).json(apiError('validation', 'item_id, price, and quantity (>= 1) are required.'));
    }

    const uid = authUserId ?? BigInt(body.guest_id);
    const isGuest = authUserId ? 0 : 1;
    const model = body.model === 'ItemCampaign' ? 'ItemCampaign' : 'Item';
    const modelType = model === 'Item' ? 'App\\Models\\Item' : 'App\\Models\\ItemCampaign';

    const item: any =
      model === 'Item'
        ? await this.prisma.items.findUnique({ where: { id: BigInt(body.item_id) } })
        : await this.prisma.item_campaigns.findUnique({ where: { id: BigInt(body.item_id) } });
    if (!item) {
      return res!.status(404).json(apiError('item', 'Product unavailable'));
    }

    const moduleId = parseModuleId(moduleHeader) ?? BigInt(body.module_id || item.module_id || 2);
    const variationStr =
      body.variation !== undefined
        ? typeof body.variation === 'string'
          ? body.variation
          : JSON.stringify(body.variation)
        : '[]';
    const addOnIdsStr =
      body.add_on_ids !== undefined
        ? typeof body.add_on_ids === 'string'
          ? body.add_on_ids
          : JSON.stringify(body.add_on_ids)
        : '[]';
    const addOnQtysStr =
      body.add_on_qtys !== undefined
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
        return res!.status(403).json(apiError('cart_item_limit', 'Maximum cart quantity exceeded'));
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
    } else {
      if (item.maximum_cart_quantity && Number(body.quantity) > item.maximum_cart_quantity) {
        return res!.status(403).json(apiError('cart_item_limit', 'Maximum cart quantity exceeded'));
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
    return res!.status(200).json(await this.formatCartRows(fresh));
  }

  @Post('customer/cart/update')
  async updateCart(
    @Req() req: any,
    @Body() body: any,
    @Headers('moduleid') moduleHeader?: string,
    @Res() res?: Response,
  ) {
    const authUserId = await extractOptionalUserId(req, this.tokenService);
    if (!body?.cart_id || (!authUserId && !body?.guest_id) || body?.price === undefined || !body?.quantity) {
      return res!.status(403).json(apiError('validation', 'cart_id, price, and quantity are required.'));
    }
    const uid = authUserId ?? BigInt(body.guest_id);
    const isGuest = authUserId ? 0 : 1;
    const moduleId = parseModuleId(moduleHeader);

    const cart = await this.prisma.carts.findUnique({ where: { id: BigInt(body.cart_id) } });
    if (!cart) return res!.status(404).json(apiError('cart_not_found', 'Not found'));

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
    return res!.status(200).json(await this.formatCartRows(fresh));
  }

  @Delete('customer/cart/remove-item')
  async removeCartItem(
    @Req() req: any,
    @Query('cart_id') cartId?: string,
    @Query('guest_id') guestId?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Res() res?: Response,
  ) {
    const authUserId = await extractOptionalUserId(req, this.tokenService);
    if (!cartId) return res!.status(403).json(apiError('cart_id', 'The cart id field is required.'));
    await this.prisma.carts.deleteMany({ where: { id: BigInt(cartId) } });
    const uid = authUserId ?? (guestId ? BigInt(guestId) : null);
    if (!uid) return res!.status(200).json([]);
    const moduleId = parseModuleId(moduleHeader);
    const fresh = await this.prisma.carts.findMany({
      where: { user_id: uid, is_guest: authUserId ? 0 : 1, ...(moduleId ? { module_id: moduleId } : {}) },
    });
    return res!.status(200).json(await this.formatCartRows(fresh));
  }

  @Delete('customer/cart/remove')
  async clearCart(
    @Req() req: any,
    @Query('guest_id') guestId?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Res() res?: Response,
  ) {
    const authUserId = await extractOptionalUserId(req, this.tokenService);
    if (!authUserId && !guestId) {
      return res!.status(403).json(apiError('guest_id', 'The guest id field is required.'));
    }
    const uid = authUserId ?? BigInt(guestId!);
    const moduleId = parseModuleId(moduleHeader);
    await this.prisma.carts.deleteMany({
      where: {
        user_id: uid,
        is_guest: authUserId ? 0 : 1,
        ...(moduleId ? { module_id: moduleId } : {}),
      },
    });
    return res!.status(200).json([]);
  }

  // ==================== WISHLIST (WishlistController) ====================
  @UseGuards(UserAuthGuard)
  @Get('customer/wish-list')
  async getWishlist(
    @Req() req: any,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Headers('latitude') latHeader?: string,
    @Headers('longitude') lngHeader?: string,
    @Res() res?: Response,
  ) {
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) return res!.status(403).json(apiError('zoneId', 'Zone id is required!'));
    const moduleId = parseModuleId(moduleHeader);
    const lat = latHeader ? Number(latHeader) : undefined;
    const lng = lngHeader ? Number(lngHeader) : undefined;

    const list = await this.prisma.wishlists.findMany({
      where: { user_id: BigInt(req.user.sub) },
      orderBy: { id: 'desc' },
    });
    const itemIds = list.map((w) => w.item_id).filter((x): x is bigint => x !== null);
    const storeIds = list.map((w) => w.store_id).filter((x): x is bigint => x !== null);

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

    return res!.status(200).json({
      item: items.map((it) => formatItemForApi(it)),
      store: stores.map((st) => formatStoreForApi(st, lat, lng)),
    });
  }

  @UseGuards(UserAuthGuard)
  @Post('customer/wish-list/add')
  async addWishlist(@Req() req: any, @Body() body: any, @Res() res: Response) {
    if (!body?.item_id && !body?.store_id) {
      return res.status(403).json(apiError('validation', 'item_id or store_id is required.'));
    }
    if (body.item_id && body.store_id) {
      return res.status(403).json(apiError('data', 'Can not add both item and store at same time'));
    }
    const existing = await this.prisma.wishlists.findFirst({
      where: {
        user_id: BigInt(req.user.sub),
        item_id: body.item_id ? BigInt(body.item_id) : null,
        store_id: body.store_id ? BigInt(body.store_id) : null,
      },
    });
    if (existing) return res.status(409).json({ message: 'Already in wishlist' });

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

  @UseGuards(UserAuthGuard)
  @Delete('customer/wish-list/remove')
  async removeWishlist(
    @Req() req: any,
    @Query('item_id') itemId?: string,
    @Query('store_id') storeId?: string,
    @Res() res?: Response,
  ) {
    if (!itemId && !storeId) {
      return res!.status(403).json(apiError('validation', 'item_id or store_id is required.'));
    }
    const deleted = await this.prisma.wishlists.deleteMany({
      where: {
        user_id: BigInt(req.user.sub),
        ...(itemId ? { item_id: BigInt(itemId) } : {}),
        ...(storeId ? { store_id: BigInt(storeId) } : {}),
      },
    });
    if (deleted.count > 0) return res!.status(200).json({ message: 'Successfully removed' });
    return res!.status(404).json({ message: 'Not found' });
  }

  // ==================== WALLET / LOYALTY / NOTIFICATIONS ====================
  @UseGuards(UserAuthGuard)
  @Get('customer/wallet/transactions')
  async walletTransactions(
    @Req() req: any,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
    @Query('type') type?: string,
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where: any = { user_id: BigInt(req.user.sub) };
    if (type === 'order') where.transaction_type = { in: ['order_place', 'order_refund', 'partial_payment'] };
    else if (type === 'loyalty_point') where.transaction_type = 'loyalty_point';
    else if (type === 'add_fund') where.transaction_type = 'add_fund';
    else if (type === 'referrer') where.transaction_type = 'referrer';
    else if (type === 'CashBack') where.transaction_type = 'CashBack';

    const [total_size, data] = await Promise.all([
      this.prisma.wallet_transactions.count({ where }),
      this.prisma.wallet_transactions.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
    ]);
    return { total_size, limit: String(limit), offset: String(offset), data };
  }

  @UseGuards(UserAuthGuard)
  @Get('customer/loyalty-point/transactions')
  async loyaltyTransactions(
    @Req() req: any,
    @Query('limit') limit = '20',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const page = Math.max(1, Number(offset) || 1);
    const where = { user_id: BigInt(req.user.sub) };
    const [total_size, data] = await Promise.all([
      this.prisma.loyalty_point_transactions.count({ where }),
      this.prisma.loyalty_point_transactions.findMany({ where, skip: (page - 1) * take, take, orderBy: { id: 'desc' } }),
    ]);
    return { total_size, limit: String(limit), offset: String(offset), data };
  }

  @UseGuards(UserAuthGuard)
  @Get('customer/notifications')
  async customerNotifications(
    @Req() req: any,
    @Headers('zoneid') zoneHeader?: string,
    @Res() res?: Response,
  ) {
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) return res!.status(403).json(apiError('zoneId', 'Zone id is required!'));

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
    const formattedUser = userNotifs.map((u) => ({ ...u, data: parseJson(u.data, {}) }));
    return res!.status(200).json([...formattedBroadcasts, ...formattedUser]);
  }

  // ==================== COUPONS (CouponController) ====================
  private async fetchValidCoupons(zoneIds: bigint[], moduleId?: bigint, customerId?: string | null) {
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

    const out: any[] = [];
    for (const c of coupons) {
      const custArr = parseJson<any[]>(c.customer_id, ['all']).map(String);
      const custOk = custArr.includes('all') || (customerId && custArr.includes(String(customerId)));

      if (c.coupon_type === 'store_wise') {
        const sIds = parseJson<any[]>(c.data, []).map((x) => BigInt(x));
        const st = sIds.length
          ? await this.prisma.stores.findFirst({
              where: { id: { in: sIds }, status: 1, ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}) },
            })
          : null;
        if (st && custOk) out.push({ ...c, data: st.name, store_id: Number(st.id) });
      } else if (c.coupon_type === 'zone_wise') {
        const cZones = parseJson<any[]>(c.data, []).map(String);
        if (zoneIds.some((z) => cZones.includes(String(z)))) out.push(c);
      } else if (c.store_id) {
        const st = await this.prisma.stores.findFirst({
          where: { id: c.store_id, status: 1, ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}) },
        });
        if (st) out.push(c);
      } else if (custOk) {
        out.push(c);
      }
    }
    return out;
  }

  @Get('coupon/list/all')
  async listAllCoupons(
    @Req() req: any,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Query('customer_id') customerId?: string,
    @Res() res?: Response,
  ) {
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) return res!.status(403).json(apiError('zoneId', 'Zone id is required'));
    const authUser = await extractOptionalUserId(req, this.tokenService);
    const data = await this.fetchValidCoupons(zoneIds, parseModuleId(moduleHeader), authUser ? String(authUser) : customerId);
    return res!.status(200).json(data);
  }

  @UseGuards(UserAuthGuard)
  @Get('coupon/list')
  async listCoupons(
    @Req() req: any,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Res() res?: Response,
  ) {
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) return res!.status(403).json(apiError('zoneId', 'Zone id is required'));
    const data = await this.fetchValidCoupons(zoneIds, parseModuleId(moduleHeader), req.user.sub);
    return res!.status(200).json(data);
  }

  @UseGuards(UserAuthGuard)
  @Get('coupon/apply')
  async applyCoupon(
    @Req() req: any,
    @Query('code') code?: string,
    @Query('store_id') storeId?: string,
    @Res() res?: Response,
  ) {
    if (!code || !storeId) {
      return res!.status(403).json(apiError('validation', 'code and store_id are required.'));
    }
    const coupon = await this.prisma.coupons.findFirst({ where: { code, status: 1 } });
    if (!coupon) return res!.status(404).json(apiError('coupon', 'Not found'));

    const today = new Date();
    if ((coupon.expire_date && coupon.expire_date < today) || (coupon.start_date && coupon.start_date > today)) {
      return res!.status(407).json(apiError('coupon', 'Coupon expired'));
    }

    const userId = BigInt(req.user.sub);
    const custArr = parseJson<any[]>(coupon.customer_id, ['all']).map(String);
    if (!custArr.includes('all') && !custArr.includes(String(userId))) {
      return res!.status(403).json(apiError('coupon', 'You are not eligible for this coupon'));
    }

    if (coupon.limit && coupon.limit > 0) {
      const used = await this.prisma.orders.count({ where: { user_id: userId, coupon_code: code } });
      if (used >= coupon.limit) {
        return res!.status(406).json(apiError('coupon', 'Coupon usage limit over'));
      }
    }

    return res!.status(200).json(coupon);
  }

  // ==================== CASHBACK (CashBackController) ====================
  @UseGuards(UserAuthGuard)
  @Get('cashback/list')
  async listCashback(@Req() req: any) {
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
      if (!custOk) return false;
      if (cb.same_user_limit && cb.same_user_limit > 0) {
        const used = usedMap.get(String(cb.id)) || 0;
        if (used >= cb.same_user_limit) return false;
      }
      return true;
    });
  }

  @UseGuards(UserAuthGuard)
  @Get('cashback/getCashback')
  async getCashback(@Req() req: any, @Query('amount') amountStr?: string, @Res() res?: Response) {
    if (amountStr === undefined || amountStr === '') {
      return res!.status(403).json(apiError('amount', 'The amount field is required.'));
    }
    const amount = Number(amountStr);
    const list = await this.listCashback(req);
    let best: any = null;
    let bestAmt = 0;

    for (const cb of list) {
      if (amount < Number(cb.min_purchase || 0)) continue;
      let calc =
        cb.cashback_type === 'percentage'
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
    return res!.status(200).json(best || { calculated_amount: 0 });
  }
}
