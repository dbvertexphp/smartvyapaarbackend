import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { mkdir, writeFile } from 'fs/promises';
import { join, extname } from 'path';
import { AuthGuard } from '../../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

@UseGuards(AuthGuard)
@Controller('admin')
export class AdminPromotionsController {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== SIDEBAR LIVE ORDER COUNTS ====================
  @Get('sidebar-counts')
  async sidebarCounts(@Query('module_id') moduleId?: string) {
    const modFilter: any = moduleId ? { module_id: BigInt(moduleId) } : {};
    const [
      all,
      scheduled,
      pending,
      accepted,
      processing,
      item_on_the_way,
      delivered,
      canceled,
      failed,
      refunded,
      offline,
      refund_requested,
      ad_requests,
    ] = await Promise.all([
      this.prisma.orders.count({ where: modFilter }),
      this.prisma.orders.count({ where: { ...modFilter, scheduled: 1 } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: 'pending' } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: 'accepted' } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: { in: ['confirmed', 'processing'] } } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: { in: ['handover', 'picked_up'] } } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: 'delivered' } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: 'canceled' } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: 'failed' } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: 'refunded' } }),
      this.prisma.orders.count({ where: { ...modFilter, payment_method: 'offline_payment' } }),
      this.prisma.orders.count({ where: { ...modFilter, order_status: 'refund_requested' } }),
      this.prisma.advertisements.count({ where: { status: 'pending' } }),
    ]);

    return {
      all,
      scheduled,
      pending,
      accepted,
      processing,
      item_on_the_way,
      delivered,
      canceled,
      failed,
      refunded,
      offline,
      refund_requested,
      ad_requests,
    };
  }

  // ==================== POS (NEW SALE — FULL LARAVEL POSController LOGIC) ====================
  @Get('pos/extra-charge')
  async posExtraCharge(
    @Query('distance') distStr = '1',
    @Query('self_delivery_status') selfDelStr = '0',
  ) {
    const distance = Number(distStr) || 1;
    const selfDel = Number(selfDelStr) || 0;
    if (selfDel === 1) return { extra_charges: 0, vehicle_id: null };

    const vehicle = await this.prisma.d_m_vehicles.findFirst({
      where: {
        status: 1,
        OR: [
          { starting_coverage_area: { lte: distance }, maximum_coverage_area: { gte: distance } },
          { starting_coverage_area: { gte: distance } },
        ],
      },
      orderBy: { starting_coverage_area: 'asc' },
    });
    return {
      extra_charges: vehicle ? Number(vehicle.extra_charges || 0) : 0,
      vehicle_id: vehicle ? Number(vehicle.id) : null,
    };
  }

  @Get('pos/customer/:id')
  async posCustomerData(@Param('id') id: string) {
    const customer = await this.prisma.users.findUnique({ where: { id: BigInt(id) } });
    if (!customer) return { data: null };
    return {
      data: {
        id: Number(customer.id),
        customer_name: `${customer.f_name || ''} ${customer.l_name || ''}`.trim(),
        customer_phone: customer.phone,
        customer_email: customer.email,
        wallet_balance: Number(customer.wallet_balance || 0),
        image: customer.image,
      },
    };
  }

  @Post('pos/customer')
  async posCreateCustomer(@Body() b: any) {
    const fName = String(b.f_name || '').trim();
    const lName = String(b.l_name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const phone = String(b.phone || '').trim();
    if (!fName || !lName || !email || !phone) {
      throw new BadRequestException('First name, last name, email, and phone are required');
    }
    const [dupEmail, dupPhone] = await Promise.all([
      this.prisma.users.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } }),
      this.prisma.users.findFirst({ where: { phone } }),
    ]);
    if (dupEmail) throw new ConflictException('Email is already taken by another customer');
    if (dupPhone) throw new ConflictException('Phone number is already taken by another customer');

    const hash = await bcrypt.hash('password', 10);
    const now = new Date();
    const customer = await this.prisma.users.create({
      data: {
        f_name: fName,
        l_name: lName,
        email,
        phone,
        password: hash,
        is_from_pos: 1,
        status: 1,
        wallet_balance: 0,
        loyalty_point: 0,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'Customer added successfully!', customer };
  }

  @Post('pos/place-order')
  async placePosOrder(@Body() body: any) {
    const now = new Date();
    const items: any[] = Array.isArray(body.items) ? body.items : [];
    if (!body.user_id) throw new BadRequestException('No customer selected');
    if (!items.length) throw new BadRequestException('Cart is empty');
    if (!body.store_id) throw new BadRequestException('Please select a store');

    const paymentType = body.payment_method === 'wallet' ? 'wallet' : 'cash_on_delivery';
    const address = body.address;
    if (!address || !address.contact_person_name || !address.contact_person_number || !address.latitude || !address.longitude) {
      throw new BadRequestException('Please set valid delivery information and location on the map');
    }

    const [customer, store, settingsRows] = await Promise.all([
      this.prisma.users.findUnique({ where: { id: BigInt(body.user_id) } }),
      this.prisma.stores.findUnique({ where: { id: BigInt(body.store_id) } }),
      this.prisma.business_settings.findMany({
        where: { key: { in: ['wallet_status', 'tax_included', 'max_cod_order_amount'] } },
      }),
    ]);

    if (!customer) throw new BadRequestException('Customer not found');
    if (!store) throw new BadRequestException('Sorry, the store is not available');

    const settingsMap = new Map(settingsRows.map((s) => [s.key, s.value]));
    if (paymentType === 'wallet' && settingsMap.get('wallet_status') !== '1') {
      throw new BadRequestException('Customer wallet payment is disabled in business settings');
    }

    // Check store subscription limits (exact Laravel logic)
    const activeSub = await this.prisma.store_subscriptions.findFirst({
      where: { store_id: store.id, status: 1 },
      orderBy: { id: 'desc' },
    });
    let selfDeliveryStatus = store.self_delivery_system;
    if (store.store_business_model === 'subscription' && activeSub) {
      selfDeliveryStatus = activeSub.self_delivery;
      if (activeSub.max_order !== 'unlimited' && Number(activeSub.max_order) <= 0) {
        throw new BadRequestException('The store has reached the maximum number of orders');
      }
    } else if (store.store_business_model === 'unsubscribed') {
      throw new BadRequestException('The store is not subscribed or subscription has expired');
    }

    // Calculate vehicle extra charges based on distance
    const distance = Number(address.distance || 0);
    let extraCharges = 0;
    let vehicleId: bigint | null = null;
    if (selfDeliveryStatus !== 1) {
      const vehicle = await this.prisma.d_m_vehicles.findFirst({
        where: {
          status: 1,
          OR: [
            { starting_coverage_area: { lte: distance }, maximum_coverage_area: { gte: distance } },
            { starting_coverage_area: { gte: distance } },
          ],
        },
        orderBy: { starting_coverage_area: 'asc' },
      });
      if (vehicle) {
        extraCharges = Number(vehicle.extra_charges || 0);
        vehicleId = vehicle.id;
      }
    }

    const deliveryCharge = Number(address.delivery_fee || 0) + extraCharges;

    // Validate stock & calculate exact line totals from DB items
    let productPrice = 0;
    let totalAddonPrice = 0;
    let storeDiscountAmount = 0;
    const orderDetailsToInsert: any[] = [];
    const stockUpdates: Array<{ id: bigint; qty: number }> = [];

    for (const c of items) {
      const product = await this.prisma.items.findUnique({ where: { id: BigInt(c.id) } });
      if (!product) continue;
      const qty = Math.max(1, Number(c.quantity || 1));
      if (product.stock !== null && product.stock !== undefined && product.stock < qty) {
        throw new BadRequestException(`Product "${product.name}" is out of stock (available: ${product.stock})`);
      }

      const unitPrice = Number(c.price ?? product.price ?? 0);
      const itemDiscVal = Number(product.discount || 0);
      const discountOnItem =
        product.discount_type === 'percent' ? (unitPrice * itemDiscVal) / 100 : Math.min(unitPrice, itemDiscVal);
      const addonPrice = Number(c.addon_price || 0);

      productPrice += unitPrice * qty;
      totalAddonPrice += addonPrice;
      storeDiscountAmount += discountOnItem * qty;

      orderDetailsToInsert.push({
        item_id: product.id,
        item_details: JSON.stringify({
          id: Number(product.id),
          name: product.name,
          image: product.image,
          price: unitPrice,
          discount: itemDiscVal,
          discount_type: product.discount_type,
        }),
        quantity: qty,
        price: unitPrice,
        tax_amount: 0,
        discount_on_item: discountOnItem,
        discount_type: 'discount_on_product',
        variant: String(c.variant || ''),
        variation: JSON.stringify(c.variations || []),
        add_ons: JSON.stringify(c.add_ons || []),
        total_add_on_price: addonPrice,
        created_at: now,
        updated_at: now,
      });

      stockUpdates.push({ id: product.id, qty });
    }

    // Apply Extra Discount (amount or percent)
    const extraDisc = Number(body.extra_discount || 0);
    const extraDiscType = body.extra_discount_type === 'percent' ? 'percent' : 'amount';
    if (extraDisc > 0) {
      const baseForExtra = Math.max(0, productPrice + totalAddonPrice - storeDiscountAmount);
      storeDiscountAmount += extraDiscType === 'percent' ? (baseForExtra * extraDisc) / 100 : extraDisc;
    }

    const totalPrice = Math.max(0, productPrice + totalAddonPrice - storeDiscountAmount);
    const taxPercent = body.tax_percentage !== undefined ? Number(body.tax_percentage) : Number(store.tax || 0);
    const taxIncluded = settingsMap.get('tax_included') === '1';
    const totalTaxAmount =
      taxPercent > 0
        ? taxIncluded
          ? (totalPrice * taxPercent) / (100 + taxPercent)
          : (totalPrice * taxPercent) / 100
        : 0;
    const taxAdded = taxIncluded ? 0 : totalTaxAmount;
    const finalOrderAmount = Math.round((totalPrice + taxAdded + deliveryCharge) * 100) / 100;

    // Max COD check
    const maxCod = Number(settingsMap.get('max_cod_order_amount') || 0);
    if (maxCod > 0 && paymentType === 'cash_on_delivery' && finalOrderAmount > maxCod) {
      throw new BadRequestException(`You cannot order more than ₹ ${maxCod} on a Cash On Delivery order`);
    }

    // Wallet balance check & debit
    if (paymentType === 'wallet') {
      const curBal = Number(customer.wallet_balance || 0);
      if (curBal < finalOrderAmount) {
        throw new BadRequestException(`Insufficient wallet balance (Available: ₹ ${curBal})`);
      }
    }

    // Generate next sequential Order ID (exact Laravel logic: 100000 + count + 1 or latest + 1)
    const [orderCount, latestOrder] = await Promise.all([
      this.prisma.orders.count(),
      this.prisma.orders.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }),
    ]);
    let nextId = BigInt(100000 + orderCount + 1);
    if (latestOrder && latestOrder.id >= nextId) {
      nextId = latestOrder.id + BigInt(1);
    }

    const otp = String(Math.floor(1000 + Math.random() * 9000));

    const order = await this.prisma.orders.create({
      data: {
        id: nextId,
        user_id: customer.id,
        store_id: store.id,
        module_id: store.module_id,
        zone_id: store.zone_id,
        dm_vehicle_id: vehicleId,
        distance,
        delivery_charge: deliveryCharge,
        original_delivery_charge: deliveryCharge,
        delivery_address: JSON.stringify(address),
        store_discount_amount: storeDiscountAmount,
        tax_percentage: taxPercent,
        total_tax_amount: totalTaxAmount,
        tax_status: taxIncluded ? 'included' : 'excluded',
        order_amount: finalOrderAmount,
        payment_method: paymentType,
        payment_status: paymentType === 'wallet' ? 'paid' : 'unpaid',
        order_status: paymentType === 'wallet' ? 'confirmed' : 'pending',
        order_type: 'delivery',
        checked: 1,
        otp,
        schedule_at: now,
        order_note: body.note || null,
        created_at: now,
        updated_at: now,
      },
    });

    if (orderDetailsToInsert.length) {
      await this.prisma.order_details.createMany({
        data: orderDetailsToInsert.map((d) => ({ ...d, order_id: order.id })),
      });
    }

    // Update stock & order counts
    for (const su of stockUpdates) {
      await this.prisma.items.update({
        where: { id: su.id },
        data: { stock: { decrement: su.qty }, order_count: { increment: su.qty } },
      });
    }
    await this.prisma.stores.update({
      where: { id: store.id },
      data: { order_count: { increment: 1 }, total_order: { increment: 1 } },
    });

    // Deduct wallet & create wallet transaction if wallet payment
    if (paymentType === 'wallet') {
      const newBal = Number(customer.wallet_balance || 0) - finalOrderAmount;
      await this.prisma.users.update({
        where: { id: customer.id },
        data: { wallet_balance: newBal, order_count: { increment: 1 } },
      });
      await this.prisma.wallet_transactions.create({
        data: {
          user_id: customer.id,
          transaction_id: randomUUID(),
          credit: 0,
          debit: finalOrderAmount,
          admin_bonus: 0,
          balance: newBal,
          transaction_type: 'order_place',
          reference: String(order.id),
          created_at: now,
          updated_at: now,
        },
      });
    } else {
      await this.prisma.users.update({
        where: { id: customer.id },
        data: { order_count: { increment: 1 } },
      });
    }

    return { message: 'Order placed successfully!', order };
  }

  // ==================== ORDER REFUNDS ====================
  @Get('refund/list')
  async listRefunds(
    @Query('status') status = 'pending',
    @Query('search') search?: string,
    @Query('module_id') moduleId?: string,
    @Query('zone_id') zoneId?: string,
    @Query('store_id') storeId?: string,
    @Query('order_type') orderType?: string,
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string,
  ) {
    const where: any = {};
    if (status === 'pending' || status === 'requested') where.refund_status = 'pending';
    else if (status === 'approved' || status === 'refunded') where.refund_status = { in: ['approved', 'refunded'] };
    else if (status === 'rejected') where.refund_status = 'rejected';
    if (search && /^\d+$/.test(search.trim())) where.order_id = BigInt(search.trim());
    if (fromDate || toDate) {
      where.created_at = {};
      if (fromDate) where.created_at.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        where.created_at.lte = end;
      }
    }
    const refunds = await this.prisma.refunds.findMany({ where, orderBy: { id: 'desc' }, take: 100 });

    const orderIds = [...new Set(refunds.map((r) => r.order_id))];
    const userIds = [...new Set(refunds.map((r) => r.user_id))];
    const [orders, users, qtyGroups] = await Promise.all([
      orderIds.length
        ? this.prisma.orders.findMany({
            where: { id: { in: orderIds } },
            select: { id: true, store_id: true, module_id: true, zone_id: true, order_type: true, order_amount: true, order_status: true, created_at: true },
          })
        : [],
      userIds.length
        ? this.prisma.users.findMany({
            where: { id: { in: userIds } },
            select: { id: true, f_name: true, l_name: true, phone: true },
          })
        : [],
      orderIds.length
        ? this.prisma.order_details.groupBy({
            by: ['order_id'],
            where: { order_id: { in: orderIds } },
            _sum: { quantity: true },
          })
        : [],
    ]);
    const storeIds = [...new Set(orders.map((o) => o.store_id).filter(Boolean))] as bigint[];
    const stores = storeIds.length
      ? await this.prisma.stores.findMany({ where: { id: { in: storeIds } }, select: { id: true, name: true } })
      : [];

    const orderMap = new Map(orders.map((o) => [String(o.id), o]));
    const userMap = new Map(users.map((u) => [String(u.id), u]));
    const storeMap = new Map(stores.map((s) => [String(s.id), s.name]));
    const qtyMap = new Map(qtyGroups.map((q) => [String(q.order_id), q._sum.quantity ?? 1]));

    let data = refunds.map((r) => {
      const ord = orderMap.get(String(r.order_id));
      const usr = userMap.get(String(r.user_id));
      return {
        ...r,
        module_id: ord?.module_id ? Number(ord.module_id) : null,
        zone_id: ord?.zone_id ? Number(ord.zone_id) : null,
        store_id: ord?.store_id ? Number(ord.store_id) : null,
        order_type: ord?.order_type || 'delivery',
        customer_name: usr ? `${usr.f_name || ''} ${usr.l_name || ''}`.trim() || 'Customer' : `User #${r.user_id}`,
        customer_phone: usr?.phone || '-',
        store_name: ord?.store_id ? storeMap.get(String(ord.store_id)) || '-' : '-',
        item_quantity: qtyMap.get(String(r.order_id)) ?? 1,
        order_status: ord?.order_status || r.refund_status,
      };
    });
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) {
      data = data.filter((d) => String(d.module_id) === String(moduleId));
    }
    if (zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId)) {
      data = data.filter((d) => String(d.zone_id) === String(zoneId));
    }
    if (storeId && storeId !== 'all' && /^\d+$/.test(storeId)) {
      data = data.filter((d) => String(d.store_id) === String(storeId));
    }
    if (orderType && orderType !== 'all') {
      data = data.filter((d) => d.order_type === orderType);
    }
    return { total: data.length, data };
  }

  @Put('refund/:id/status')
  async updateRefundStatus(
    @Param('id') id: string,
    @Body() body: { refund_status: string; admin_note?: string },
  ) {
    const now = new Date();
    const updated = await this.prisma.refunds.update({
      where: { id: BigInt(id) },
      data: {
        refund_status: body.refund_status,
        ...(body.admin_note !== undefined ? { admin_note: body.admin_note } : {}),
        updated_at: now,
      },
    });
    // Sync order_status just like Laravel OrderController
    if (body.refund_status === 'approved' || body.refund_status === 'refunded') {
      await this.prisma.orders.updateMany({
        where: { id: updated.order_id },
        data: { order_status: 'refunded', refunded: now, updated_at: now },
      });
    } else if (body.refund_status === 'rejected') {
      await this.prisma.orders.updateMany({
        where: { id: updated.order_id },
        data: { order_status: 'refund_request_canceled', refund_request_canceled: now, updated_at: now },
      });
    }
    return { message: 'Refund status updated', refund: updated };
  }

  @Get('refund/reasons')
  async listRefundReasons() {
    const [reasons, modeSetting] = await Promise.all([
      this.prisma.refund_reasons.findMany({ orderBy: { id: 'desc' } }),
      this.prisma.business_settings.findFirst({ where: { key: 'refund_active_status' } }),
    ]);
    return { refund_active_status: modeSetting?.value === '1', data: reasons };
  }

  @Post('refund/reasons')
  async createRefundReason(@Body() body: { reason: string }) {
    const now = new Date();
    const created = await this.prisma.refund_reasons.create({
      data: { reason: body.reason, status: 1, created_at: now, updated_at: now },
    });
    return { message: 'Refund reason added', data: created };
  }

  @Put('refund/reasons/:id')
  async updateRefundReason(@Param('id') id: string, @Body() body: { reason: string }) {
    const updated = await this.prisma.refund_reasons.update({
      where: { id: BigInt(id) },
      data: { reason: body.reason, updated_at: new Date() },
    });
    return { message: 'Refund reason updated', data: updated };
  }

  @Patch('refund/reasons/:id/status')
  async toggleRefundReason(@Param('id') id: string, @Body() body: { status: number }) {
    const updated = await this.prisma.refund_reasons.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Updated', data: updated };
  }

  @Delete('refund/reasons/:id')
  async deleteRefundReason(@Param('id') id: string) {
    await this.prisma.refund_reasons.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  @Patch('refund/settings')
  async toggleRefundMode(@Body() body: { refund_active_status: boolean }) {
    const now = new Date();
    const val = body.refund_active_status ? '1' : '0';
    const existing = await this.prisma.business_settings.findFirst({ where: { key: 'refund_active_status' } });
    if (existing) {
      await this.prisma.business_settings.update({ where: { id: existing.id }, data: { value: val, updated_at: now } });
    } else {
      await this.prisma.business_settings.create({
        data: { key: 'refund_active_status', value: val, created_at: now, updated_at: now },
      });
    }
    return { message: 'Refund mode updated', refund_active_status: body.refund_active_status };
  }

  // ==================== FLASH SALES ====================
  @Get('flash-sale/list')
  async listFlashSales(
    @Query('search') search?: string,
    @Query('module_id') moduleId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 25));
    const where: any = {};
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) where.module_id = BigInt(moduleId);
    if (search?.trim()) {
      const terms = search.trim().split(/\s+/).filter(Boolean);
      where.OR = terms.map((t) => ({ title: { contains: t, mode: 'insensitive' } }));
    }

    const [total, sales, langRow] = await Promise.all([
      this.prisma.flash_sales.count({ where }),
      this.prisma.flash_sales.findMany({
        where,
        orderBy: { title: 'asc' },
        skip: (p - 1) * l,
        take: l,
      }),
      this.prisma.business_settings.findFirst({ where: { key: 'language' } }),
    ]);

    const saleIds = sales.map((s) => s.id);
    let activeCountMap = new Map<string, number>();
    if (saleIds.length) {
      const fsItems = await this.prisma.flash_sale_items.findMany({
        where: { flash_sale_id: { in: saleIds }, available_stock: { gt: 0 }, status: 1 },
        select: { flash_sale_id: true, item_id: true },
      });
      const itemIds = [...new Set(fsItems.map((fi) => fi.item_id))];
      const activeItems = itemIds.length
        ? await this.prisma.items.findMany({
            where: { id: { in: itemIds } },
            select: { id: true, store_id: true },
          })
        : [];
      const storeIds = [...new Set(activeItems.map((it) => it.store_id))];
      const activeStores = storeIds.length
        ? await this.prisma.stores.findMany({
            where: { id: { in: storeIds }, status: 1 },
            select: { id: true },
          })
        : [];
      const activeStoreSet = new Set(activeStores.map((st) => String(st.id)));
      const validItemSet = new Set(
        activeItems.filter((it) => activeStoreSet.has(String(it.store_id))).map((it) => String(it.id)),
      );
      for (const fi of fsItems) {
        if (validItemSet.has(String(fi.item_id))) {
          const k = String(fi.flash_sale_id);
          activeCountMap.set(k, (activeCountMap.get(k) || 0) + 1);
        }
      }
    }

    let languages: string[] = ['en'];
    try {
      const parsed = JSON.parse(langRow?.value || '["en"]');
      if (Array.isArray(parsed) && parsed.length) languages = parsed;
    } catch {}

    const data = sales.map((s) => ({
      ...s,
      active_products: activeCountMap.get(String(s.id)) ?? 0,
    }));
    return { total, page: p, limit: l, languages, data };
  }

  @Get('flash-sale/available-items')
  async getFlashSaleAvailableItems(
    @Query('module_id') moduleId?: string,
    @Query('zone_id') zoneId?: string,
    @Query('flash_sale_id') flashSaleId?: string,
    @Query('search') search?: string,
  ) {
    const now = new Date();
    const runningSales = await this.prisma.flash_sales.findMany({
      where: { start_date: { lte: now }, end_date: { gte: now } },
      select: { id: true },
    });
    const excludeSaleIds = runningSales.map((s) => s.id);
    if (flashSaleId && /^\d+$/.test(flashSaleId)) {
      excludeSaleIds.push(BigInt(flashSaleId));
    }
    const excludedFsItems = excludeSaleIds.length
      ? await this.prisma.flash_sale_items.findMany({
          where: { flash_sale_id: { in: excludeSaleIds } },
          select: { item_id: true },
        })
      : [];
    const excludedItemIds = [...new Set(excludedFsItems.map((fi) => fi.item_id))];

    let allowedStoreIds: bigint[] | undefined;
    if (zoneId && /^\d+$/.test(zoneId)) {
      const zStores = await this.prisma.stores.findMany({
        where: { zone_id: BigInt(zoneId), status: 1 },
        select: { id: true },
      });
      allowedStoreIds = zStores.map((s) => s.id);
    }

    const where: any = { status: 1 };
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) where.module_id = BigInt(moduleId);
    if (excludedItemIds.length) where.id = { notIn: excludedItemIds };
    if (allowedStoreIds) where.store_id = { in: allowedStoreIds };
    if (search?.trim()) where.name = { contains: search.trim(), mode: 'insensitive' };

    const items = await this.prisma.items.findMany({
      where,
      orderBy: { name: 'asc' },
      take: 500,
      select: { id: true, name: true, price: true, stock: true, store_id: true, image: true },
    });
    const storeIds = [...new Set(items.map((i) => i.store_id))];
    const stores = storeIds.length
      ? await this.prisma.stores.findMany({
          where: { id: { in: storeIds } },
          select: { id: true, name: true },
        })
      : [];
    const storeMap = new Map(stores.map((s) => [String(s.id), s.name]));

    return {
      data: items.map((it) => ({
        ...it,
        store_name: storeMap.get(String(it.store_id)) || '',
      })),
    };
  }

  @Get('flash-sale/edit/:id')
  async getFlashSaleById(@Param('id') id: string) {
    const sale = await this.prisma.flash_sales.findUnique({ where: { id: BigInt(id) } });
    if (!sale) throw new BadRequestException('Flash sale not found');
    const [translations, langRow] = await Promise.all([
      this.prisma.translations.findMany({
        where: {
          translationable_type: 'App\\Models\\FlashSale',
          translationable_id: BigInt(id),
          key: 'title',
        },
      }),
      this.prisma.business_settings.findFirst({ where: { key: 'language' } }),
    ]);
    let languages: string[] = ['en'];
    try {
      const parsed = JSON.parse(langRow?.value || '["en"]');
      if (Array.isArray(parsed) && parsed.length) languages = parsed;
    } catch {}
    const transMap: Record<string, string> = {};
    for (const t of translations) {
      if (t.locale) transMap[t.locale] = t.value || '';
    }
    return { data: { ...sale, translations: transMap }, languages };
  }

  @Post('flash-sale/store')
  async createFlashSale(@Body() body: any) {
    const title = String(body.title ?? '').trim();
    if (!title) throw new BadRequestException('Title is required!');
    if (title.length > 100) throw new BadRequestException('Title must not exceed 100 characters');
    if (!body.start_date || !body.end_date) throw new BadRequestException('Start date and end date are required');

    const adminPct = Number(body.admin_discount_percentage);
    const vendorPct = Number(body.vendor_discount_percentage);
    if (isNaN(adminPct) || isNaN(vendorPct) || adminPct < 0.01 || adminPct > 100 || vendorPct < 0.01 || vendorPct > 100) {
      throw new BadRequestException('Discount percentage must be between 0.01 and 100');
    }
    if (Math.abs(adminPct + vendorPct - 100) > 0.001) {
      throw new BadRequestException('Invalid distribution of discount! Total discount bearer must be 100%.');
    }

    const now = new Date();
    const sale = await this.prisma.flash_sales.create({
      data: {
        module_id: BigInt(body.module_id || 2),
        title,
        admin_discount_percentage: adminPct,
        vendor_discount_percentage: vendorPct,
        start_date: new Date(body.start_date),
        end_date: new Date(body.end_date),
        is_publish: 0,
        created_at: now,
        updated_at: now,
      },
    });

    if (body.translations && typeof body.translations === 'object') {
      for (const [locale, val] of Object.entries(body.translations)) {
        const text = String(val ?? '').trim();
        if (locale !== 'default' && text) {
          await this.prisma.translations.create({
            data: {
              translationable_type: 'App\\Models\\FlashSale',
              translationable_id: sale.id,
              locale,
              key: 'title',
              value: text,
              created_at: now,
              updated_at: now,
            },
          });
        }
      }
    }

    return { message: 'Flash sale added successfully', flash_sale: sale };
  }

  @Put('flash-sale/update/:id')
  async updateFlashSale(@Param('id') id: string, @Body() body: any) {
    const title = String(body.title ?? '').trim();
    if (!title) throw new BadRequestException('Title is required!');
    if (title.length > 100) throw new BadRequestException('Title must not exceed 100 characters');
    if (!body.start_date || !body.end_date) throw new BadRequestException('Start date and end date are required');

    const adminPct = Number(body.admin_discount_percentage);
    const vendorPct = Number(body.vendor_discount_percentage);
    if (isNaN(adminPct) || isNaN(vendorPct) || adminPct < 0.01 || adminPct > 100 || vendorPct < 0.01 || vendorPct > 100) {
      throw new BadRequestException('Discount percentage must be between 0.01 and 100');
    }
    if (Math.abs(adminPct + vendorPct - 100) > 0.001) {
      throw new BadRequestException('Invalid distribution of discount! Total discount bearer must be 100%.');
    }

    const now = new Date();
    const sale = await this.prisma.flash_sales.update({
      where: { id: BigInt(id) },
      data: {
        title,
        admin_discount_percentage: adminPct,
        vendor_discount_percentage: vendorPct,
        start_date: new Date(body.start_date),
        end_date: new Date(body.end_date),
        updated_at: now,
      },
    });

    if (body.translations && typeof body.translations === 'object') {
      for (const [locale, val] of Object.entries(body.translations)) {
        if (locale === 'default') continue;
        const text = String(val ?? '').trim();
        const existing = await this.prisma.translations.findFirst({
          where: {
            translationable_type: 'App\\Models\\FlashSale',
            translationable_id: sale.id,
            locale,
            key: 'title',
          },
        });
        if (existing) {
          if (text) {
            await this.prisma.translations.update({
              where: { id: existing.id },
              data: { value: text, updated_at: now },
            });
          } else {
            await this.prisma.translations.delete({ where: { id: existing.id } });
          }
        } else if (text) {
          await this.prisma.translations.create({
            data: {
              translationable_type: 'App\\Models\\FlashSale',
              translationable_id: sale.id,
              locale,
              key: 'title',
              value: text,
              created_at: now,
              updated_at: now,
            },
          });
        }
      }
    }

    return { message: 'Flash sale updated successfully', flash_sale: sale };
  }

  @Get('flash-sale/:id/items')
  async listFlashSaleItems(
    @Param('id') id: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 25));
    const sale = await this.prisma.flash_sales.findUnique({ where: { id: BigInt(id) } });
    if (!sale) throw new BadRequestException('Flash sale not found');

    let filterItemIds: bigint[] | undefined;
    if (search?.trim()) {
      const terms = search.trim().split(/\s+/).filter(Boolean);
      const matched = await this.prisma.items.findMany({
        where: { OR: terms.map((t) => ({ name: { contains: t, mode: 'insensitive' } })) },
        select: { id: true },
      });
      filterItemIds = matched.map((m) => m.id);
    }

    const where: any = { flash_sale_id: BigInt(id) };
    if (filterItemIds) where.item_id = { in: filterItemIds };

    const [total, rows] = await Promise.all([
      this.prisma.flash_sale_items.count({ where }),
      this.prisma.flash_sale_items.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (p - 1) * l,
        take: l,
      }),
    ]);

    const itemIds = [...new Set(rows.map((r) => r.item_id))];
    const items = itemIds.length
      ? await this.prisma.items.findMany({
          where: { id: { in: itemIds } },
          select: { id: true, name: true, image: true, price: true, stock: true, store_id: true },
        })
      : [];
    const storeIds = [...new Set(items.map((i) => i.store_id))];
    const stores = storeIds.length
      ? await this.prisma.stores.findMany({
          where: { id: { in: storeIds } },
          select: { id: true, name: true },
        })
      : [];
    const storeMap = new Map(stores.map((s) => [String(s.id), s]));
    const map = new Map(
      items.map((i) => [
        String(i.id),
        {
          ...i,
          store: storeMap.get(String(i.store_id)) || null,
          image_full_url: i.image ? `http://localhost:5000/storage/product/${i.image}` : null,
        },
      ]),
    );

    return {
      flash_sale: sale,
      total,
      page: p,
      limit: l,
      data: rows.map((r) => ({ ...r, item: map.get(String(r.item_id)) || null })),
    };
  }

  @Post('flash-sale/:id/items')
  async addFlashSaleItem(@Param('id') id: string, @Body() body: any) {
    if (!body.item_id) throw new BadRequestException('Product is required!');
    const stock = Number(body.stock);
    if (!stock || stock < 1) throw new BadRequestException('Total stock must be at least 1');

    const discountType = body.discount_type || 'percent';
    const discount = Number(body.discount ?? 0);
    if (isNaN(discount) || discount < 0) throw new BadRequestException('Invalid discount value');

    const existing = await this.prisma.flash_sale_items.findFirst({
      where: { flash_sale_id: BigInt(id), item_id: BigInt(body.item_id) },
    });
    if (existing) throw new BadRequestException('Item already exists in this flash sale!');

    const item = await this.prisma.items.findUnique({ where: { id: BigInt(body.item_id) } });
    if (!item) throw new BadRequestException('Item not found');

    if (item.stock !== null && item.stock !== undefined && stock > Number(item.stock)) {
      throw new BadRequestException(`Item stock exceeded! Available stock is ${item.stock}.`);
    }

    const basePrice = Number(item.price || 0);
    const discountAmount =
      discountType === 'percent' ? (basePrice / 100) * discount : discount;
    if (discountAmount >= basePrice) {
      throw new BadRequestException('Item discount amount exceeded item price!');
    }

    const finalPrice = basePrice - discountAmount;
    const now = new Date();
    const created = await this.prisma.flash_sale_items.create({
      data: {
        flash_sale_id: BigInt(id),
        item_id: item.id,
        stock,
        sold: 0,
        available_stock: stock,
        discount_type: discountType,
        discount,
        discount_amount: discountAmount,
        price: finalPrice,
        status: 1,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'Item added successfully', data: created };
  }

  @Patch('flash-sale/items/:itemId/status')
  async toggleFlashSaleItemStatus(@Param('itemId') itemId: string, @Body() body: { status: number }) {
    const updated = await this.prisma.flash_sale_items.update({
      where: { id: BigInt(itemId) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Flash sale publish updated', data: updated };
  }

  @Delete('flash-sale/items/:itemId')
  async removeFlashSaleItem(@Param('itemId') itemId: string) {
    await this.prisma.flash_sale_items.delete({ where: { id: BigInt(itemId) } });
    return { message: 'Item deleted successfully' };
  }

  @Patch('flash-sale/publish/:id')
  async toggleFlashSalePublish(@Param('id') id: string, @Body() body: { is_publish: number }) {
    const targetId = BigInt(id);
    const publishVal = Number(body.is_publish) ? 1 : 0;
    const sale = await this.prisma.flash_sales.update({
      where: { id: targetId },
      data: { is_publish: publishVal, updated_at: new Date() },
    });
    if (publishVal === 1) {
      await this.prisma.flash_sales.updateMany({
        where: { id: { not: targetId }, module_id: sale.module_id },
        data: { is_publish: 0, updated_at: new Date() },
      });
    }
    return { message: 'Flash sale publish updated', flash_sale: sale };
  }

  @Delete('flash-sale/delete/:id')
  async deleteFlashSale(@Param('id') id: string) {
    const targetId = BigInt(id);
    await this.prisma.flash_sale_items.deleteMany({ where: { flash_sale_id: targetId } });
    await this.prisma.translations.deleteMany({
      where: { translationable_type: 'App\\Models\\FlashSale', translationable_id: targetId },
    });
    await this.prisma.flash_sales.delete({ where: { id: targetId } });
    return { message: 'Flash sale deleted successfully' };
  }

  // ==================== OTHER BANNERS (MODULE WISE BANNERS) ====================
  @Get('other-banner/list')
  async listOtherBanners(@Query('module_id') moduleId?: string) {
    const where: any = moduleId ? { module_id: BigInt(moduleId) } : {};
    const data = await this.prisma.module_wise_banners.findMany({ where, orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  @Post('other-banner/store')
  @UseInterceptors(FileInterceptor('image'))
  async createOtherBanner(@Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const now = new Date();
    const moduleId = BigInt(body.module_id || 2);
    const key = body.key || 'promotional_banner';
    let value = body.value || '';

    if (file) {
      const ext = extname(file.originalname) || '.png';
      value = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'promotional_banner');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, value), file.buffer);
    }

    const existing = await this.prisma.module_wise_banners.findFirst({
      where: { module_id: moduleId, key },
    });

    const banner = existing
      ? await this.prisma.module_wise_banners.update({
          where: { id: existing.id },
          data: { value, status: 1, updated_at: now },
        })
      : await this.prisma.module_wise_banners.create({
          data: {
            module_id: moduleId,
            key,
            value,
            type: body.type || 'promotional_banner',
            status: 1,
            created_at: now,
            updated_at: now,
          },
        });
    return { message: 'Other banner saved', banner };
  }

  @Patch('other-banner/status/:id')
  async toggleOtherBanner(@Param('id') id: string, @Body() body: { status: number }) {
    const banner = await this.prisma.module_wise_banners.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Other banner status updated', banner };
  }

  @Delete('other-banner/delete/:id')
  async deleteOtherBanner(@Param('id') id: string) {
    await this.prisma.module_wise_banners.delete({ where: { id: BigInt(id) } });
    return { message: 'Other banner deleted' };
  }

  // ==================== REFERRAL LIST (GROUPED BY REFERRER) ====================
  @Get('referral/list')
  async listReferrals(
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string,
    @Query('search') search?: string,
  ) {
    const where: any = {};
    if (fromDate || toDate) {
      where.created_at = {};
      if (fromDate) where.created_at.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        where.created_at.lte = end;
      }
    }

    const rows = await this.prisma.user_refer_use.findMany({
      where,
      include: {
        users: {
          select: { id: true, f_name: true, l_name: true, phone: true, email: true, created_at: true },
        },
      },
      orderBy: { id: 'desc' },
    });

    const refIds = [...new Set(rows.map((r) => r.ref_user_id).filter(Boolean))] as number[];
    const referrers = refIds.length
      ? await this.prisma.users.findMany({
          where: { id: { in: refIds.map((id) => BigInt(id)) } },
          select: { id: true, f_name: true, l_name: true, phone: true, ref_code: true },
        })
      : [];
    const refMap = new Map(referrers.map((u) => [Number(u.id), u]));

    const grouped = new Map<number, any>();
    for (const r of rows) {
      const refId = r.ref_user_id ?? 0;
      if (!grouped.has(refId)) {
        const refUser = refMap.get(refId) || null;
        grouped.set(refId, {
          ref_user_id: refId,
          referrer_name: refUser
            ? `${refUser.f_name || ''} ${refUser.l_name || ''}`.trim() || 'User'
            : 'User Not Found',
          referrer_phone: refUser?.phone || '',
          referral_code: refUser?.ref_code || '-',
          referral_count: 0,
          total_earned: 0,
          referred_users: [],
        });
      }
      const entry = grouped.get(refId);
      entry.referral_count += 1;
      entry.total_earned = entry.referral_count * 5;
      entry.referred_users.push({
        id: Number(r.user_id),
        name: `${r.users?.f_name || ''} ${r.users?.l_name || ''}`.trim() || 'Customer',
        phone: r.users?.phone || '-',
        date: r.created_at,
        earning: 5,
      });
    }

    let data = Array.from(grouped.values());
    if (search) {
      const q = search.toLowerCase();
      data = data.filter(
        (d) =>
          d.referrer_name.toLowerCase().includes(q) ||
          d.referrer_phone.toLowerCase().includes(q) ||
          d.referral_code.toLowerCase().includes(q),
      );
    }

    return { total: data.length, data };
  }

  // ==================== PUSH NOTIFICATIONS ====================
  @Get('notification/list')
  async listNotifications(@Query('search') search?: string) {
    const where: any = search ? { title: { contains: search, mode: 'insensitive' } } : {};
    const [notifs, zones] = await Promise.all([
      this.prisma.notifications.findMany({ where, orderBy: { id: 'desc' }, take: 100 }),
      this.prisma.zones.findMany({ select: { id: true, name: true } }),
    ]);
    const zoneMap = new Map(zones.map((z) => [String(z.id), z.name]));
    const data = notifs.map((n) => ({
      ...n,
      zone_name: n.zone_id ? zoneMap.get(String(n.zone_id)) || `Zone #${n.zone_id}` : 'All',
    }));
    return { total: data.length, data };
  }

  @Post('notification/store')
  @UseInterceptors(FileInterceptor('image'))
  async createNotification(@Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const now = new Date();
    let imageName: string | null = body.image || null;
    if (file) {
      const ext = extname(file.originalname) || '.png';
      imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'notification');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
    }
    const n = await this.prisma.notifications.create({
      data: {
        title: body.title,
        description: body.description || '',
        tergat: body.tergat || 'customer',
        zone_id: body.zone_id && body.zone_id !== 'all' ? BigInt(body.zone_id) : null,
        image: imageName,
        status: 1,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'Push notification sent & saved', notification: n };
  }

  @Put('notification/update/:id')
  @UseInterceptors(FileInterceptor('image'))
  async updateNotification(@Param('id') id: string, @Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const data: any = { updated_at: new Date() };
    if (body.title !== undefined) data.title = body.title;
    if (body.description !== undefined) data.description = body.description;
    if (body.tergat !== undefined) data.tergat = body.tergat;
    if (body.zone_id !== undefined) data.zone_id = body.zone_id && body.zone_id !== 'all' ? BigInt(body.zone_id) : null;
    if (file) {
      const ext = extname(file.originalname) || '.png';
      const imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'notification');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
      data.image = imageName;
    }
    const n = await this.prisma.notifications.update({ where: { id: BigInt(id) }, data });
    return { message: 'Notification updated', notification: n };
  }

  @Patch('notification/status/:id')
  async toggleNotification(@Param('id') id: string, @Body() body: { status: number }) {
    const n = await this.prisma.notifications.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Notification status updated', notification: n };
  }

  @Delete('notification/delete/:id')
  async deleteNotification(@Param('id') id: string) {
    await this.prisma.notifications.delete({ where: { id: BigInt(id) } });
    return { message: 'Notification deleted' };
  }

  // ==================== ADVERTISEMENTS (100% Laravel AdvertisementController Parity) ====================
  private computeAdActive(startDate: Date | string, endDate: Date | string): number {
    const todayStr = new Date().toISOString().slice(0, 10);
    const startStr = new Date(startDate).toISOString().slice(0, 10);
    const endStr = new Date(endDate).toISOString().slice(0, 10);
    if (todayStr >= startStr && todayStr <= endStr) return 1;
    if (todayStr < startStr && todayStr <= endStr) return 2;
    return 0;
  }

  private async getAdLanguages(): Promise<string[]> {
    const langRow = await this.prisma.business_settings.findFirst({ where: { key: 'language' } });
    try {
      const parsed = JSON.parse(langRow?.value || '["en"]');
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch {}
    return ['en'];
  }

  private parseJsonRecord(raw: any): Record<string, string> {
    if (!raw) return {};
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    }
    return typeof raw === 'object' ? raw : {};
  }

  private async saveAdFile(file?: Express.Multer.File): Promise<string | null> {
    if (!file) return null;
    const ext = extname(file.originalname) || '.png';
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    const dir = join(process.cwd(), 'uploads', 'advertisement');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, fileName), file.buffer);
    return fileName;
  }

  private async syncAdTranslations(
    adId: bigint,
    key: 'title' | 'description',
    transMap: Record<string, string>,
    now: Date,
  ) {
    for (const [locale, val] of Object.entries(transMap)) {
      if (locale === 'default') continue;
      const text = String(val ?? '').trim();
      const existing = await this.prisma.translations.findFirst({
        where: {
          translationable_type: 'App\\Models\\Advertisement',
          translationable_id: adId,
          locale,
          key,
        },
      });
      if (existing) {
        if (text) {
          await this.prisma.translations.update({ where: { id: existing.id }, data: { value: text, updated_at: now } });
        } else {
          await this.prisma.translations.delete({ where: { id: existing.id } });
        }
      } else if (text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Advertisement',
            translationable_id: adId,
            locale,
            key,
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }
  }

  private async normalizeAdPriorities(moduleId?: bigint | null) {
    const where: any = { priority: { not: null } };
    if (moduleId) where.module_id = moduleId;
    const ads = await this.prisma.advertisements.findMany({
      where,
      orderBy: [{ priority: 'asc' }, { id: 'asc' }],
      select: { id: true, priority: true },
    });
    let nextP = 1;
    for (const a of ads) {
      if (a.priority !== nextP) {
        await this.prisma.advertisements.update({ where: { id: a.id }, data: { priority: nextP } });
      }
      nextP++;
    }
  }

  @Get('advertisement/meta')
  async getAdvertisementMeta(@Query('module_id') moduleId?: string) {
    const modWhere: any = {};
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) modWhere.module_id = BigInt(moduleId);
    const [priorityCount, languages] = await Promise.all([
      this.prisma.advertisements.count({ where: { ...modWhere, priority: { not: null } } }),
      this.getAdLanguages(),
    ]);
    return { total_adds: priorityCount + 1, languages };
  }

  @Get('advertisement/list')
  async listAdvertisements(
    @Query('mode') mode = 'list',
    @Query('ads_type') adsType?: string,
    @Query('request_type') requestType?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('module_id') moduleId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 25));
    const modWhere: any = {};
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) {
      modWhere.module_id = BigInt(moduleId);
    }

    const today = new Date();
    const todayDateOnly = new Date(today.toISOString().slice(0, 10));
    const where: any = { ...modWhere };

    if (mode === 'requests') {
      const reqKind = requestType || status || 'new';
      if (reqKind === 'update-requests') {
        where.is_updated = 1;
        where.status = 'pending';
      } else if (reqKind === 'denied-requests' || reqKind === 'denied') {
        where.status = 'denied';
      } else {
        where.is_updated = 0;
        where.status = 'pending';
      }
    } else {
      where.is_updated = 0;
      where.status = { notIn: ['pending', 'denied'] };
      const filterType = adsType || (status && status !== 'all' ? status : undefined);
      if (filterType === 'running') {
        where.status = 'approved';
        where.start_date = { lte: todayDateOnly };
        where.end_date = { gte: todayDateOnly };
      } else if (filterType === 'approved') {
        where.status = 'approved';
        where.start_date = { gt: todayDateOnly };
        where.end_date = { gte: todayDateOnly };
      } else if (filterType === 'expired') {
        where.status = 'approved';
        where.end_date = { lt: todayDateOnly };
      } else if (filterType === 'paused') {
        where.status = 'paused';
      }
    }

    if (search?.trim()) {
      const q = search.trim();
      const matchedStores = await this.prisma.stores.findMany({
        where: { name: { contains: q, mode: 'insensitive' } },
        select: { id: true },
      });
      const storeIds = matchedStores.map((s) => s.id);
      const orConds: any[] = [];
      if (/^\d+$/.test(q)) orConds.push({ id: BigInt(q) });
      if (storeIds.length) orConds.push({ store_id: { in: storeIds } });
      orConds.push({ title: { contains: q, mode: 'insensitive' } });
      where.OR = orConds;
    }

    const [total, rawRows, priorityCount, adsCount, requestTotalCount, languages] = await Promise.all([
      this.prisma.advertisements.count({ where }),
      this.prisma.advertisements.findMany({
        where,
        orderBy:
          mode === 'requests'
            ? [{ id: 'desc' }]
            : [{ priority: { sort: 'asc', nulls: 'last' } }, { id: 'desc' }],
        skip: (p - 1) * l,
        take: l,
      }),
      this.prisma.advertisements.count({ where: { ...modWhere, priority: { not: null } } }),
      this.prisma.advertisements.count({ where: modWhere }),
      this.prisma.advertisements.count({ where: { ...modWhere, status: { in: ['pending', 'denied'] } } }),
      this.getAdLanguages(),
    ]);

    const storeIds = [...new Set(rawRows.map((a) => a.store_id))];
    const stores = storeIds.length
      ? await this.prisma.stores.findMany({
          where: { id: { in: storeIds } },
          select: { id: true, name: true, email: true, logo: true, phone: true, address: true, total_order: true },
        })
      : [];
    const storeMap = new Map(stores.map((s) => [String(s.id), s]));

    const data = rawRows.map((a) => {
      const st = storeMap.get(String(a.store_id));
      return {
        ...a,
        active: this.computeAdActive(a.start_date, a.end_date),
        store_name: st?.name || `Store #${a.store_id}`,
        store_email: st?.email || '',
        store_logo: st?.logo || null,
      };
    });

    return {
      total,
      page: p,
      limit: l,
      total_adds: priorityCount + 1,
      ads_count: adsCount,
      request_total_count: requestTotalCount,
      languages,
      data,
    };
  }

  @Get('advertisement/details/:id')
  async getAdvertisementDetails(
    @Param('id') id: string,
    @Query('module_id') moduleId?: string,
    @Query('request_page_type') requestPageType?: string,
  ) {
    const adId = BigInt(id);
    const ad = await this.prisma.advertisements.findUnique({ where: { id: adId } });
    if (!ad) throw new NotFoundException('Advertisement not found');

    const navWhere: any = {};
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) {
      navWhere.module_id = BigInt(moduleId);
    } else if (ad.module_id) {
      navWhere.module_id = ad.module_id;
    }
    if (requestPageType === 'update-requests') {
      navWhere.is_updated = 1;
      navWhere.status = 'pending';
    } else if (requestPageType === 'denied-requests') {
      navWhere.status = 'denied';
    } else if (requestPageType === 'pending-requests') {
      navWhere.is_updated = 0;
      navWhere.status = 'pending';
    }

    const [store, translations, languages, priorityCount, nextRow, prevRow] = await Promise.all([
      this.prisma.stores.findUnique({
        where: { id: ad.store_id },
        select: { id: true, name: true, email: true, phone: true, address: true, logo: true, total_order: true, zone_id: true },
      }),
      this.prisma.translations.findMany({
        where: {
          translationable_type: 'App\\Models\\Advertisement',
          translationable_id: ad.id,
        },
      }),
      this.getAdLanguages(),
      this.prisma.advertisements.count({
        where: { ...(ad.module_id ? { module_id: ad.module_id } : {}), priority: { not: null } },
      }),
      this.prisma.advertisements.findFirst({
        where: { ...navWhere, id: { gt: ad.id } },
        orderBy: { id: 'asc' },
        select: { id: true },
      }),
      this.prisma.advertisements.findFirst({
        where: { ...navWhere, id: { lt: ad.id } },
        orderBy: { id: 'desc' },
        select: { id: true },
      }),
    ]);

    let storeZoneName = '';
    if (store?.zone_id) {
      const z = await this.prisma.zones.findUnique({ where: { id: store.zone_id }, select: { name: true } });
      storeZoneName = z?.name || '';
    }

    const titleTranslations: Record<string, string> = {};
    const descTranslations: Record<string, string> = {};
    for (const t of translations) {
      if (!t.locale) continue;
      if (t.key === 'title') titleTranslations[t.locale] = t.value || '';
      if (t.key === 'description') descTranslations[t.locale] = t.value || '';
    }

    return {
      data: {
        ...ad,
        active: this.computeAdActive(ad.start_date, ad.end_date),
        store: store
          ? {
              ...store,
              zone_name: storeZoneName,
              text: storeZoneName ? `${store.name} (${storeZoneName})` : store.name,
            }
          : null,
        title_translations: titleTranslations,
        description_translations: descTranslations,
      },
      total_adds: priorityCount + 1,
      next_id: nextRow ? Number(nextRow.id) : null,
      previous_id: prevRow ? Number(prevRow.id) : null,
      languages,
    };
  }

  @Post('advertisement/store')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'cover_image', maxCount: 1 },
      { name: 'profile_image', maxCount: 1 },
      { name: 'video_attachment', maxCount: 1 },
    ]),
  )
  async createAdvertisement(
    @Body() body: any,
    @UploadedFiles()
    files?: {
      cover_image?: Express.Multer.File[];
      profile_image?: Express.Multer.File[];
      video_attachment?: Express.Multer.File[];
    },
  ) {
    const title = String(body.title ?? '').trim();
    if (!title) throw new BadRequestException('Default title is required');
    if (!body.store_id) throw new BadRequestException('Please select a store');
    if (!body.start_date || !body.end_date) throw new BadRequestException('Validity dates are required');

    const startDate = new Date(body.start_date);
    const endDate = new Date(body.end_date);
    if (endDate < startDate) throw new BadRequestException('End date must be greater than or equal to start date');

    const addType = body.advertisement_type || body.add_type || 'store_promotion';
    const coverFile = files?.cover_image?.[0];
    const profileFile = files?.profile_image?.[0];
    const videoFile = files?.video_attachment?.[0];

    if (addType === 'store_promotion' && !coverFile) throw new BadRequestException('Your cover image is missing');
    if (addType === 'store_promotion' && !profileFile) throw new BadRequestException('Your profile image is missing');
    if (addType === 'video_promotion' && !videoFile) throw new BadRequestException('Your video attachment is missing');

    const store = await this.prisma.stores.findUnique({
      where: { id: BigInt(body.store_id) },
      include: { modules: { select: { id: true, module_type: true } } },
    });
    if (!store) throw new BadRequestException('Store not found');

    const moduleId = store.module_id || BigInt(body.module_id || 2);
    const moduleType = store.modules?.module_type || body.module_type || 'food';
    const newPriority =
      body.priority !== undefined && body.priority !== null && body.priority !== '' && Number(body.priority) > 0
        ? Number(body.priority)
        : null;

    if (newPriority !== null) {
      await this.prisma.advertisements.updateMany({
        where: { module_id: moduleId, priority: { gte: newPriority } },
        data: { priority: { increment: 1 } },
      });
    }

    const [coverName, profileName, videoName] = await Promise.all([
      addType === 'store_promotion' ? this.saveAdFile(coverFile) : Promise.resolve(null),
      addType === 'store_promotion' ? this.saveAdFile(profileFile) : Promise.resolve(null),
      addType === 'video_promotion' ? this.saveAdFile(videoFile) : Promise.resolve(null),
    ]);

    const now = new Date();
    const ad = await this.prisma.advertisements.create({
      data: {
        store_id: store.id,
        module_id: moduleId,
        module_type: moduleType,
        add_type: addType,
        title,
        description: String(body.description ?? ''),
        start_date: startDate,
        end_date: endDate,
        priority: newPriority,
        is_rating_active: addType === 'store_promotion' && (body.is_rating_active === '1' || body.is_rating_active === 'true' || body.is_rating_active === true || body.is_rating_active === 1) ? 1 : 0,
        is_review_active: addType === 'store_promotion' && (body.is_review_active === '1' || body.is_review_active === 'true' || body.is_review_active === true || body.is_review_active === 1) ? 1 : 0,
        is_paid: 1,
        is_updated: 0,
        cover_image: coverName,
        profile_image: profileName,
        video_attachment: videoName,
        created_by_id: BigInt(1),
        created_by_type: 'App\\Models\\Admin',
        status: 'approved',
        created_at: now,
        updated_at: now,
      },
    });

    await Promise.all([
      this.syncAdTranslations(ad.id, 'title', this.parseJsonRecord(body.title_translations), now),
      this.syncAdTranslations(ad.id, 'description', this.parseJsonRecord(body.description_translations), now),
    ]);

    return { type: 'admin', message: 'Advertisement Added Successfully', advertisement: ad };
  }

  @Put('advertisement/update/:id')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'cover_image', maxCount: 1 },
      { name: 'profile_image', maxCount: 1 },
      { name: 'video_attachment', maxCount: 1 },
    ]),
  )
  async updateAdvertisement(
    @Param('id') id: string,
    @Body() body: any,
    @UploadedFiles()
    files?: {
      cover_image?: Express.Multer.File[];
      profile_image?: Express.Multer.File[];
      video_attachment?: Express.Multer.File[];
    },
  ) {
    const existing = await this.prisma.advertisements.findUnique({ where: { id: BigInt(id) } });
    if (!existing) throw new NotFoundException('Advertisement not found');

    const title = String(body.title ?? '').trim();
    if (!title) throw new BadRequestException('Default title is required');
    if (!body.store_id) throw new BadRequestException('Please select a store');
    if (!body.start_date || !body.end_date) throw new BadRequestException('Validity dates are required');

    const startDate = new Date(body.start_date);
    const endDate = new Date(body.end_date);
    if (endDate < startDate) throw new BadRequestException('End date must be greater than or equal to start date');

    const addType = body.advertisement_type || body.add_type || existing.add_type;
    const coverFile = files?.cover_image?.[0];
    const profileFile = files?.profile_image?.[0];
    const videoFile = files?.video_attachment?.[0];

    if (existing.add_type !== addType) {
      if (addType === 'video_promotion' && !videoFile && !existing.video_attachment) {
        throw new BadRequestException('You must need to add a promotional video file');
      }
      if (addType === 'store_promotion' && ((!coverFile && !existing.cover_image) || (!profileFile && !existing.profile_image))) {
        throw new BadRequestException('You must need to add cover & profile image');
      }
    }

    const oldPriority = existing.priority;
    const newPriority =
      body.priority !== undefined && body.priority !== null && body.priority !== '' && Number(body.priority) > 0
        ? Number(body.priority)
        : null;
    const modWhere = existing.module_id ? { module_id: existing.module_id } : {};

    if (oldPriority !== newPriority) {
      if (oldPriority === null && newPriority !== null) {
        await this.prisma.advertisements.updateMany({
          where: { ...modWhere, priority: { gte: newPriority } },
          data: { priority: { increment: 1 } },
        });
      } else if (oldPriority !== null && newPriority !== null) {
        if (newPriority < oldPriority) {
          await this.prisma.advertisements.updateMany({
            where: { ...modWhere, priority: { gte: newPriority, lte: oldPriority - 1 } },
            data: { priority: { increment: 1 } },
          });
        } else if (newPriority > oldPriority) {
          await this.prisma.advertisements.updateMany({
            where: { ...modWhere, priority: { gte: oldPriority + 1, lte: newPriority } },
            data: { priority: { decrement: 1 } },
          });
        }
      }
    }

    const [coverName, profileName, videoName] = await Promise.all([
      coverFile && addType === 'store_promotion' ? this.saveAdFile(coverFile) : Promise.resolve(existing.cover_image),
      profileFile && addType === 'store_promotion' ? this.saveAdFile(profileFile) : Promise.resolve(existing.profile_image),
      videoFile && addType === 'video_promotion' ? this.saveAdFile(videoFile) : Promise.resolve(existing.video_attachment),
    ]);

    const now = new Date();
    const ad = await this.prisma.advertisements.update({
      where: { id: existing.id },
      data: {
        store_id: BigInt(body.store_id),
        add_type: addType,
        title,
        description: String(body.description ?? ''),
        start_date: startDate,
        end_date: endDate,
        priority: newPriority,
        is_rating_active: addType === 'store_promotion' && (body.is_rating_active === '1' || body.is_rating_active === 'true' || body.is_rating_active === true || body.is_rating_active === 1) ? 1 : 0,
        is_review_active: addType === 'store_promotion' && (body.is_review_active === '1' || body.is_review_active === 'true' || body.is_review_active === true || body.is_review_active === 1) ? 1 : 0,
        is_updated: 0,
        status: 'approved',
        cover_image: coverName,
        profile_image: profileName,
        video_attachment: videoName,
        updated_at: now,
      },
    });

    await Promise.all([
      this.syncAdTranslations(ad.id, 'title', this.parseJsonRecord(body.title_translations), now),
      this.syncAdTranslations(ad.id, 'description', this.parseJsonRecord(body.description_translations), now),
    ]);

    return { message: 'Advertisement Updated Successfully', advertisement: ad };
  }

  @Post('advertisement/copy/:id')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'cover_image', maxCount: 1 },
      { name: 'profile_image', maxCount: 1 },
      { name: 'video_attachment', maxCount: 1 },
    ]),
  )
  async copyAdvertisement(
    @Param('id') id: string,
    @Body() body: any,
    @UploadedFiles()
    files?: {
      cover_image?: Express.Multer.File[];
      profile_image?: Express.Multer.File[];
      video_attachment?: Express.Multer.File[];
    },
  ) {
    const source = await this.prisma.advertisements.findUnique({ where: { id: BigInt(id) } });
    if (!source) throw new NotFoundException('Source advertisement not found');

    const title = String(body.title ?? '').trim();
    if (!title) throw new BadRequestException('Default title is required');
    if (!body.store_id) throw new BadRequestException('Please select a store');
    if (!body.start_date || !body.end_date) throw new BadRequestException('Validity dates are required');

    const startDate = new Date(body.start_date);
    const endDate = new Date(body.end_date);
    if (endDate < startDate) throw new BadRequestException('End date must be greater than or equal to start date');

    const addType = body.advertisement_type || body.add_type || source.add_type;
    const store = await this.prisma.stores.findUnique({
      where: { id: BigInt(body.store_id) },
      include: { modules: { select: { id: true, module_type: true } } },
    });
    if (!store) throw new BadRequestException('Store not found');

    const moduleId = store.module_id || source.module_id || BigInt(2);
    const newPriority =
      body.priority !== undefined && body.priority !== null && body.priority !== '' && Number(body.priority) > 0
        ? Number(body.priority)
        : null;

    if (newPriority !== null) {
      await this.prisma.advertisements.updateMany({
        where: { module_id: moduleId, priority: { gte: newPriority } },
        data: { priority: { increment: 1 } },
      });
    }

    const [coverName, profileName, videoName] = await Promise.all([
      addType === 'store_promotion'
        ? files?.cover_image?.[0]
          ? this.saveAdFile(files.cover_image[0])
          : Promise.resolve(source.cover_image)
        : Promise.resolve(null),
      addType === 'store_promotion'
        ? files?.profile_image?.[0]
          ? this.saveAdFile(files.profile_image[0])
          : Promise.resolve(source.profile_image)
        : Promise.resolve(null),
      addType === 'video_promotion'
        ? files?.video_attachment?.[0]
          ? this.saveAdFile(files.video_attachment[0])
          : Promise.resolve(source.video_attachment)
        : Promise.resolve(null),
    ]);

    const now = new Date();
    const created = await this.prisma.advertisements.create({
      data: {
        store_id: store.id,
        module_id: moduleId,
        module_type: store.modules?.module_type || source.module_type || 'food',
        add_type: addType,
        title,
        description: String(body.description ?? ''),
        start_date: startDate,
        end_date: endDate,
        priority: newPriority,
        is_rating_active: addType === 'store_promotion' && (body.is_rating_active === '1' || body.is_rating_active === 'true' || body.is_rating_active === true || body.is_rating_active === 1) ? 1 : 0,
        is_review_active: addType === 'store_promotion' && (body.is_review_active === '1' || body.is_review_active === 'true' || body.is_review_active === true || body.is_review_active === 1) ? 1 : 0,
        is_paid: 1,
        is_updated: 0,
        cover_image: coverName,
        profile_image: profileName,
        video_attachment: videoName,
        created_by_id: BigInt(1),
        created_by_type: 'App\\Models\\Admin',
        status: 'approved',
        created_at: now,
        updated_at: now,
      },
    });

    await Promise.all([
      this.syncAdTranslations(created.id, 'title', this.parseJsonRecord(body.title_translations), now),
      this.syncAdTranslations(created.id, 'description', this.parseJsonRecord(body.description_translations), now),
    ]);

    return { message: 'Advertisement Added Successfully', advertisement: created };
  }

  @Patch('advertisement/status/:id')
  async updateAdvertisementStatus(
    @Param('id') id: string,
    @Body() body: { status: string; pause_note?: string; cancellation_note?: string; approved?: boolean | number },
  ) {
    if (body.status === 'paused' && !String(body.pause_note || '').trim()) {
      throw new BadRequestException('Pause note is required');
    }
    if (body.status === 'denied' && !String(body.cancellation_note || '').trim()) {
      throw new BadRequestException('Cancellation note is required');
    }
    const ad = await this.prisma.advertisements.update({
      where: { id: BigInt(id) },
      data: {
        status: ['paused', 'approved', 'denied'].includes(body.status) ? body.status : undefined,
        pause_note: body.pause_note ?? null,
        cancellation_note: body.cancellation_note ?? null,
        is_updated: 0,
        updated_at: new Date(),
      },
    });
    const message =
      body.status === 'paused'
        ? 'Advertisement Paused Successfully'
        : body.status === 'denied'
          ? 'Advertisement Denied Successfully'
          : body.approved
            ? 'Advertisement Approved Successfully'
            : 'Advertisement Resumed Successfully';
    return { message, advertisement: ad };
  }

  @Patch('advertisement/paid-status/:id')
  async toggleAdvertisementPaidStatus(@Param('id') id: string) {
    const existing = await this.prisma.advertisements.findUnique({ where: { id: BigInt(id) } });
    if (!existing) throw new NotFoundException('Advertisement not found');
    const ad = await this.prisma.advertisements.update({
      where: { id: existing.id },
      data: { is_paid: existing.is_paid === 1 ? 0 : 1, updated_at: new Date() },
    });
    return { message: 'Payment status updated Successfully', advertisement: ad };
  }

  @Patch('advertisement/priority/:id')
  async updateAdvertisementPriority(@Param('id') id: string, @Body() body: { priority_value?: number | string | null }) {
    const existing = await this.prisma.advertisements.findUnique({ where: { id: BigInt(id) } });
    if (!existing) throw new NotFoundException('Advertisement not found');

    const oldPriority = existing.priority;
    const raw = body.priority_value;
    const newPriority = raw !== undefined && raw !== null && raw !== '' && Number(raw) > 0 ? Number(raw) : null;
    const modWhere = existing.module_id ? { module_id: existing.module_id } : {};

    if (oldPriority !== newPriority) {
      if (oldPriority === null && newPriority !== null) {
        await this.prisma.advertisements.updateMany({
          where: { ...modWhere, priority: { gte: newPriority } },
          data: { priority: { increment: 1 } },
        });
      } else if (oldPriority !== null && newPriority !== null) {
        if (newPriority < oldPriority) {
          await this.prisma.advertisements.updateMany({
            where: { ...modWhere, priority: { gte: newPriority, lte: oldPriority - 1 } },
            data: { priority: { increment: 1 } },
          });
        } else if (newPriority > oldPriority) {
          await this.prisma.advertisements.updateMany({
            where: { ...modWhere, priority: { gte: oldPriority + 1, lte: newPriority } },
            data: { priority: { decrement: 1 } },
          });
        }
      }
    }

    await this.prisma.advertisements.update({
      where: { id: existing.id },
      data: { priority: newPriority, updated_at: new Date() },
    });
    await this.normalizeAdPriorities(existing.module_id);
    return { message: 'Advertisement priority updated Successfully' };
  }

  @Patch('advertisement/update-date/:id')
  async updateAdvertisementDate(
    @Param('id') id: string,
    @Body() body: { start_date: string; end_date: string },
  ) {
    if (!body.start_date || !body.end_date) throw new BadRequestException('Start date and end date are required');
    const startDate = new Date(body.start_date);
    const endDate = new Date(body.end_date);
    if (endDate < startDate) throw new BadRequestException('End date must be greater than start date');
    const ad = await this.prisma.advertisements.update({
      where: { id: BigInt(id) },
      data: { start_date: startDate, end_date: endDate, updated_at: new Date() },
    });
    return { message: 'Validity updated', advertisement: ad };
  }

  @Delete('advertisement/delete/:id')
  async deleteAdvertisement(@Param('id') id: string) {
    const existing = await this.prisma.advertisements.findUnique({ where: { id: BigInt(id) } });
    if (!existing) throw new NotFoundException('Advertisement not found');
    await this.prisma.translations.deleteMany({
      where: { translationable_type: 'App\\Models\\Advertisement', translationable_id: existing.id },
    });
    await this.prisma.advertisements.delete({ where: { id: existing.id } });
    await this.normalizeAdPriorities(existing.module_id);
    return { message: 'Advertisement deleted successfully' };
  }
}
