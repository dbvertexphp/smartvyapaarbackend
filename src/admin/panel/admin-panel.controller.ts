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
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { mkdir, writeFile } from 'fs/promises';
import { join, extname } from 'path';
import { AuthGuard } from '../../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

@UseGuards(AuthGuard)
@Controller('admin')
export class AdminPanelController {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== DASHBOARD (100% Laravel DashboardController Parity) ====================
  private getPeriodBounds(type: string): { start: Date; end: Date } | null {
    const now = new Date();
    if (type === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      return { start, end };
    }
    if (type === 'this_year') {
      return {
        start: new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0),
        end: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999),
      };
    }
    if (type === 'this_month') {
      return {
        start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
      };
    }
    if (type === 'this_week') {
      // Exact Carbon::now()->startOfWeek() (Monday) to endOfWeek() (Sunday)
      const day = now.getDay();
      const diffToMon = day === 0 ? -6 : 1 - day;
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon, 0, 0, 0, 0);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
      return { start, end };
    }
    return null;
  }

  private async calcOrderStats(
    zoneId: string | undefined,
    activeModule: any | null,
    statisticsType = 'overall',
  ) {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const in30Min = new Date(now.getTime() + 30 * 60 * 1000);
    const bounds = this.getPeriodBounds(statisticsType);
    const isParcel = activeModule?.module_type === 'parcel';

    const modFilter: any = activeModule ? { module_id: activeModule.id } : {};
    const zoneFilter: any = zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId) ? { zone_id: BigInt(zoneId) } : {};
    const orderTypeFilter: any = isParcel
      ? { order_type: 'parcel' }
      : { order_type: { in: ['take_away', 'delivery'] } };

    const orderBase: any = { ...modFilter, ...zoneFilter, ...orderTypeFilter };
    const dateCond = (field: string) =>
      bounds ? { [field]: { gte: bounds.start, lte: bounds.end } } : {};
    const newlyRange = bounds ? { gte: bounds.start, lte: bounds.end } : { gte: thirtyDaysAgo };

    const itemWhere: any = { ...modFilter };
    const storeWhere: any = { ...modFilter, ...zoneFilter };
    const customerWhere: any = isParcel && zoneFilter.zone_id ? { ...zoneFilter } : {};

    // Exact Order::SearchingForDeliveryman()->OrderScheduledIn(30)
    const searchingWhere: any = {
      ...orderBase,
      delivery_man_id: null,
      order_type: { in: ['delivery', 'parcel'] },
      order_status: {
        notIn: ['delivered', 'failed', 'canceled', 'refund_requested', 'refund_request_canceled', 'refunded'],
      },
      ...dateCond('created_at'),
      OR: [{ schedule_at: null }, { schedule_at: { lte: in30Min } }],
    };

    const [
      productsCount,
      productsNewlyAdded,
      ordersCount,
      ordersNewlyAdded,
      storesCount,
      storesNewlyAdded,
      customersCount,
      customersNewlyAdded,
      unassigned,
      accepted,
      packaging,
      outForDelivery,
      delivered,
      canceled,
      refunded,
      refundRequested,
      paymentFailed,
    ] = await Promise.all([
      this.prisma.items.count({ where: itemWhere }),
      this.prisma.items.count({ where: { ...itemWhere, created_at: newlyRange } }),
      this.prisma.orders.count({
        where: isParcel && statisticsType === 'today' ? { ...orderBase, ...dateCond('created_at') } : orderBase,
      }),
      this.prisma.orders.count({ where: { ...orderBase, schedule_at: newlyRange } }),
      this.prisma.stores.count({ where: storeWhere }),
      this.prisma.stores.count({ where: { ...storeWhere, created_at: newlyRange } }),
      this.prisma.users.count({ where: customerWhere }),
      this.prisma.users.count({ where: { ...customerWhere, created_at: newlyRange } }),
      this.prisma.orders.count({ where: searchingWhere }),
      this.prisma.orders.count({ where: { ...orderBase, order_status: 'accepted', ...dateCond('accepted') } }),
      this.prisma.orders.count({
        where: { ...orderBase, order_status: { in: ['confirmed', 'processing', 'handover'] }, ...dateCond('processing') },
      }),
      this.prisma.orders.count({ where: { ...orderBase, order_status: 'picked_up', ...dateCond('picked_up') } }),
      this.prisma.orders.count({ where: { ...orderBase, order_status: 'delivered', ...dateCond('delivered') } }),
      this.prisma.orders.count({ where: { ...orderBase, order_status: 'canceled', ...dateCond('canceled') } }),
      this.prisma.orders.count({ where: { ...orderBase, order_status: 'refunded', ...dateCond('refunded') } }),
      this.prisma.orders.count({
        where: { ...orderBase, order_status: 'refund_requested', ...dateCond('refund_requested') },
      }),
      this.prisma.orders.count({ where: { ...orderBase, order_status: 'failed', ...dateCond('failed') } }),
    ]);

    return {
      stats: {
        products: productsCount,
        products_newly_added: productsNewlyAdded,
        orders: ordersCount,
        orders_newly_added: ordersNewlyAdded,
        stores: storesCount,
        stores_newly_added: storesNewlyAdded,
        customers: customersCount,
        customers_newly_added: customersNewlyAdded,
      },
      order_status: {
        unassigned,
        accepted,
        packaging,
        out_for_delivery: outForDelivery,
        delivered,
        canceled,
        refunded,
        refund_requested: refundRequested,
        payment_failed: paymentFailed,
      },
    };
  }

  private async calcUserOverview(
    zoneId: string | undefined,
    activeModule: any | null,
    userOverview = 'overall',
  ) {
    const bounds = this.getPeriodBounds(userOverview);
    const createdFilter = bounds ? { created_at: { gte: bounds.start, lte: bounds.end } } : {};
    const zoneFilter: any = zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId) ? { zone_id: BigInt(zoneId) } : {};
    const modFilter: any = activeModule ? { module_id: activeModule.id } : {};

    const [customer, stores, delivery_man] = await Promise.all([
      this.prisma.users.count({ where: { ...zoneFilter, ...createdFilter } }),
      this.prisma.stores.count({ where: { ...modFilter, ...zoneFilter, ...createdFilter } }),
      this.prisma.delivery_men.count({
        where: { application_status: 'approved', ...zoneFilter, ...createdFilter },
      }),
    ]);

    return {
      customer,
      stores,
      delivery_man,
      total_users: activeModule?.module_type === 'parcel' ? customer + delivery_man : customer + stores + delivery_man,
    };
  }

  private async calcCommissionOverview(
    zoneId: string | undefined,
    activeModule: any | null,
    commissionOverview = 'this_year',
  ) {
    const now = new Date();
    const modFilter: any = activeModule ? { module_id: activeModule.id } : {};
    const zoneFilter: any = zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId) ? { zone_id: BigInt(zoneId) } : {};

    // Exact OrderTransaction::NotRefunded() scope
    const notRefundedWhere: any = {
      ...modFilter,
      ...zoneFilter,
      OR: [
        { status: null },
        { status: { notIn: ['refunded_with_delivery_charge', 'refunded_without_delivery_charge'] } },
      ],
    };

    const bounds = this.getPeriodBounds(
      commissionOverview === 'this_week' || commissionOverview === 'this_month' ? commissionOverview : 'this_year',
    )!;

    const transactions = await this.prisma.order_transactions.findMany({
      where: { ...notRefundedWhere, created_at: { gte: bounds.start, lte: bounds.end } },
      select: {
        order_amount: true,
        admin_commission: true,
        admin_expense: true,
        delivery_fee_comission: true,
        created_at: true,
      },
    });

    let labels: string[] = [];
    let totalSell: number[] = [];
    let adminCommission: number[] = [];
    let deliveryCommission: number[] = [];

    if (commissionOverview === 'this_week') {
      labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      totalSell = new Array(7).fill(0);
      adminCommission = new Array(7).fill(0);
      deliveryCommission = new Array(7).fill(0);
      for (const tx of transactions) {
        if (!tx.created_at) continue;
        const d = tx.created_at.getDay();
        const idx = d === 0 ? 6 : d - 1;
        totalSell[idx] += Number(tx.order_amount ?? 0);
        adminCommission[idx] +=
          Number(tx.admin_commission ?? 0) + Number(tx.admin_expense ?? 0) - Number(tx.delivery_fee_comission ?? 0);
        deliveryCommission[idx] += Number(tx.delivery_fee_comission ?? 0);
      }
    } else if (commissionOverview === 'this_month') {
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      labels = ['Day 1-7', 'Day 8-14', 'Day 15-21', `Day 22-${daysInMonth}`];
      totalSell = new Array(4).fill(0);
      adminCommission = new Array(4).fill(0);
      deliveryCommission = new Array(4).fill(0);
      for (const tx of transactions) {
        if (!tx.created_at) continue;
        const dom = tx.created_at.getDate();
        const idx = dom <= 7 ? 0 : dom <= 14 ? 1 : dom <= 21 ? 2 : 3;
        totalSell[idx] += Number(tx.order_amount ?? 0);
        adminCommission[idx] +=
          Number(tx.admin_commission ?? 0) + Number(tx.admin_expense ?? 0) - Number(tx.delivery_fee_comission ?? 0);
        deliveryCommission[idx] += Number(tx.delivery_fee_comission ?? 0);
      }
    } else {
      labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      totalSell = new Array(12).fill(0);
      adminCommission = new Array(12).fill(0);
      deliveryCommission = new Array(12).fill(0);
      for (const tx of transactions) {
        if (!tx.created_at) continue;
        const idx = tx.created_at.getMonth();
        totalSell[idx] += Number(tx.order_amount ?? 0);
        adminCommission[idx] +=
          Number(tx.admin_commission ?? 0) + Number(tx.admin_expense ?? 0) - Number(tx.delivery_fee_comission ?? 0);
        deliveryCommission[idx] += Number(tx.delivery_fee_comission ?? 0);
      }
    }

    const grossSale = Math.round(totalSell.reduce((a, b) => a + b, 0));
    return {
      gross_sale: grossSale,
      charts: {
        labels,
        total_sell: totalSell.map((v) => Math.round(v * 100) / 100),
        commission: adminCommission.map((v) => Math.round(v * 100) / 100),
        delivery_commission: deliveryCommission.map((v) => Math.round(v * 100) / 100),
      },
    };
  }

  private async resolveActiveModule(moduleId?: string) {
    const modules = await this.prisma.modules.findMany({ where: { status: 1 }, orderBy: { id: 'asc' } });
    const activeModule = moduleId
      ? modules.find((m) => String(m.id) === String(moduleId)) || modules[0]
      : modules.find((m) => m.module_type === 'food') || modules[0];
    return { modules, activeModule: activeModule || null };
  }

  @Get('dashboard')
  async dashboard(
    @Query('module_id') moduleId?: string,
    @Query('zone_id') zoneId = 'all',
    @Query('statistics_type') statisticsType = 'overall',
    @Query('commission_overview') commissionOverview = 'this_year',
    @Query('user_overview') userOverview = 'overall',
  ) {
    const [{ modules, activeModule }, zones] = await Promise.all([
      this.resolveActiveModule(moduleId),
      this.prisma.zones.findMany({
        where: { status: 1 },
        select: { id: true, name: true, display_name: true, status: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const modFilter: any = activeModule ? { module_id: activeModule.id } : {};
    const zoneFilter: any = zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId) ? { zone_id: BigInt(zoneId) } : {};
    const storeWhere: any = { ...modFilter, ...zoneFilter };

    // If zone filter is active, filter items by stores belonging to that zone + module (exact Laravel whereHas('store'))
    let itemZoneFilter: any = { ...modFilter };
    if (zoneFilter.zone_id) {
      const zoneStores = await this.prisma.stores.findMany({
        where: storeWhere,
        select: { id: true },
      });
      itemZoneFilter = { ...modFilter, store_id: { in: zoneStores.map((s) => s.id) } };
    }

    const [
      orderStatsRes,
      userOverviewRes,
      commissionRes,
      topRestaurants,
      wishlistGroups,
      topSell,
      topRatedFoods,
      topDeliveryman,
      topCustomers,
    ] = await Promise.all([
      this.calcOrderStats(zoneId, activeModule, statisticsType),
      this.calcUserOverview(zoneId, activeModule, userOverview),
      this.calcCommissionOverview(zoneId, activeModule, commissionOverview),
      this.prisma.stores.findMany({
        where: { ...storeWhere, order_count: { gt: 0 } },
        take: 6,
        orderBy: { order_count: 'desc' },
        select: { id: true, name: true, logo: true, order_count: true },
      }),
      this.prisma.wishlists.groupBy({
        by: ['store_id'],
        where: { store_id: { not: null } },
        _count: { store_id: true },
        orderBy: { _count: { store_id: 'desc' } },
        take: 24,
      }),
      this.prisma.items.findMany({
        where: { ...itemZoneFilter, order_count: { gt: 0 } },
        take: 6,
        orderBy: { order_count: 'desc' },
        select: { id: true, name: true, image: true, order_count: true },
      }),
      this.prisma.items.findMany({
        where: { ...itemZoneFilter, rating_count: { gt: 0 } },
        take: 6,
        orderBy: { rating_count: 'desc' },
        select: { id: true, name: true, image: true, rating_count: true, avg_rating: true },
      }),
      this.prisma.delivery_men.findMany({
        where: { application_status: 'approved', ...zoneFilter, order_count: { gt: 0 } },
        take: 6,
        orderBy: { order_count: 'desc' },
        select: { id: true, f_name: true, l_name: true, phone: true, image: true, order_count: true },
      }),
      this.prisma.users.findMany({
        where: { ...zoneFilter, order_count: { gt: 0 } },
        take: 6,
        orderBy: { order_count: 'desc' },
        select: { id: true, f_name: true, l_name: true, phone: true, image: true, order_count: true },
      }),
    ]);

    const wishStoreIds = wishlistGroups.map((w) => w.store_id).filter(Boolean) as bigint[];
    const wishStores = wishStoreIds.length
      ? await this.prisma.stores.findMany({
          where: { id: { in: wishStoreIds }, ...storeWhere },
          select: { id: true, name: true, logo: true },
        })
      : [];
    const wishStoreMap = new Map(wishStores.map((s) => [String(s.id), s]));
    const popularStores = wishlistGroups
      .filter((w) => w.store_id && wishStoreMap.has(String(w.store_id)))
      .slice(0, 6)
      .map((w) => ({
        store_id: Number(w.store_id),
        count: w._count.store_id,
        store: wishStoreMap.get(String(w.store_id)),
      }));

    return {
      active_module: activeModule,
      modules,
      zones,
      stats: {
        ...orderStatsRes.stats,
        gross_sale: commissionRes.gross_sale,
      },
      order_status: orderStatsRes.order_status,
      user_overview: userOverviewRes,
      charts: commissionRes.charts,
      top_restaurants: topRestaurants,
      popular_stores: popularStores,
      top_sell: topSell,
      top_rated_foods: topRatedFoods,
      top_deliveryman: topDeliveryman,
      top_customers: topCustomers,
    };
  }

  // Exact Laravel POST /admin/dashboard-stats/order
  @Post('dashboard-stats/order')
  async dashboardStatsOrder(@Body() body: any) {
    const { activeModule } = await this.resolveActiveModule(body?.module_id);
    return this.calcOrderStats(body?.zone_id || 'all', activeModule, body?.statistics_type || 'overall');
  }

  // Exact Laravel POST /admin/dashboard-stats/zone
  @Post('dashboard-stats/zone')
  async dashboardStatsZone(@Body() body: any) {
    return this.dashboard(
      body?.module_id,
      body?.zone_id || 'all',
      body?.statistics_type || 'overall',
      body?.commission_overview || 'this_year',
      body?.user_overview || 'overall',
    );
  }

  // Exact Laravel POST /admin/dashboard-stats/user-overview
  @Post('dashboard-stats/user-overview')
  async dashboardStatsUserOverview(@Body() body: any) {
    const { activeModule } = await this.resolveActiveModule(body?.module_id);
    const user_overview = await this.calcUserOverview(
      body?.zone_id || 'all',
      activeModule,
      body?.user_overview || 'overall',
    );
    return { user_overview };
  }

  // Exact Laravel POST /admin/dashboard-stats/commission-overview
  @Post('dashboard-stats/commission-overview')
  async dashboardStatsCommissionOverview(@Body() body: any) {
    const { activeModule } = await this.resolveActiveModule(body?.module_id);
    return this.calcCommissionOverview(
      body?.zone_id || 'all',
      activeModule,
      body?.commission_overview || 'this_year',
    );
  }

  // Exact Laravel GET /admin/users (DashboardController::user_dashboard)
  @Get('dashboard/users')
  async userDashboard(@Query('zone_id') zoneId = 'all') {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const yearEnd = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const zoneFilter: any = zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId) ? { zone_id: BigInt(zoneId) } : {};

    const [
      totalCustomers,
      activeCustomers,
      blockedCustomers,
      newlyJoinedCustomers,
      thisMonthCustomers,
      yearUsers,
      activeDeliveryman,
      inactiveDeliveryman,
      blockedDeliveryman,
      newlyJoinedDeliveryman,
      totalReviews,
      positiveReviews,
      goodReviews,
      neutralReviews,
      negativeReviews,
      employeesCount,
    ] = await Promise.all([
      this.prisma.users.count({ where: zoneFilter }),
      this.prisma.users.count({ where: { ...zoneFilter, status: true } }),
      this.prisma.users.count({ where: { ...zoneFilter, status: false } }),
      this.prisma.users.count({ where: { ...zoneFilter, created_at: { gte: thirtyDaysAgo } } }),
      this.prisma.users.count({ where: { ...zoneFilter, created_at: { gte: monthStart } } }),
      this.prisma.users.findMany({
        where: { ...zoneFilter, created_at: { gte: yearStart, lte: yearEnd } },
        select: { created_at: true },
      }),
      this.prisma.delivery_men.count({ where: { ...zoneFilter, application_status: 'approved', active: true } }),
      this.prisma.delivery_men.count({ where: { ...zoneFilter, application_status: 'approved', active: false } }),
      this.prisma.delivery_men.count({ where: { ...zoneFilter, application_status: 'approved', status: false } }),
      this.prisma.delivery_men.count({ where: { ...zoneFilter, created_at: { gte: thirtyDaysAgo } } }),
      this.prisma.reviews.count(),
      this.prisma.reviews.count({ where: { rating: { in: [4, 5] } } }),
      this.prisma.reviews.count({ where: { rating: 3 } }),
      this.prisma.reviews.count({ where: { rating: 2 } }),
      this.prisma.reviews.count({ where: { rating: 1 } }),
      this.prisma.admins.count({ where: { role_id: { not: BigInt(1) }, ...zoneFilter } }),
    ]);

    const monthlyUsers = new Array(12).fill(0);
    for (const u of yearUsers) {
      if (u.created_at) monthlyUsers[u.created_at.getMonth()]++;
    }

    return {
      customers: {
        total: totalCustomers,
        active: activeCustomers,
        blocked: blockedCustomers,
        newly_joined: newlyJoinedCustomers,
        this_month: thisMonthCustomers,
        monthly: monthlyUsers,
      },
      deliverymen: {
        active: activeDeliveryman,
        inactive: inactiveDeliveryman,
        blocked: blockedDeliveryman,
        newly_joined: newlyJoinedDeliveryman,
      },
      reviews: {
        total: totalReviews,
        positive: positiveReviews,
        good: goodReviews,
        neutral: neutralReviews,
        negative: negativeReviews,
      },
      employees_count: employeesCount,
    };
  }

  // Exact Laravel GET /admin/dispatch (DashboardController::dispatch_dashboard)
  @Get('dashboard/dispatch')
  async dispatchDashboard(@Query('zone_id') zoneId = 'all') {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const zoneFilter: any = zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId) ? { zone_id: BigInt(zoneId) } : {};

    const [activeDm, inactiveDm, suspendedDm, newlyJoinedDm, searchingOrders, ongoingOrders] = await Promise.all([
      this.prisma.delivery_men.count({ where: { ...zoneFilter, active: true } }),
      this.prisma.delivery_men.count({ where: { ...zoneFilter, application_status: 'approved', active: false } }),
      this.prisma.delivery_men.count({ where: { ...zoneFilter, application_status: 'approved', status: false } }),
      this.prisma.delivery_men.count({ where: { ...zoneFilter, created_at: { gte: thirtyDaysAgo } } }),
      this.prisma.orders.count({
        where: {
          ...zoneFilter,
          delivery_man_id: null,
          order_type: { in: ['delivery', 'parcel'] },
          order_status: { notIn: ['delivered', 'failed', 'canceled', 'refund_requested', 'refunded'] },
        },
      }),
      this.prisma.orders.count({
        where: { ...zoneFilter, order_status: { in: ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'] } },
      }),
    ]);

    return {
      active_deliveryman: activeDm,
      inactive_deliveryman: inactiveDm,
      suspend_deliveryman: suspendedDm,
      newly_joined_deliveryman: newlyJoinedDm,
      searching_orders: searchingOrders,
      ongoing_orders: ongoingOrders,
    };
  }

  // ==================== ORDERS ====================
  @Get('order/list')
  async listOrders(
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('zone_id') zoneId?: string,
    @Query('store_id') storeId?: string,
    @Query('module_id') moduleId?: string,
    @Query('order_type') orderType?: string,
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
    const where: any = {};
    if (status && status !== 'all') {
      if (status === 'scheduled') where.scheduled = 1;
      else if (status === 'processing') where.order_status = { in: ['confirmed', 'processing'] };
      else if (status === 'item_on_the_way') where.order_status = { in: ['handover', 'picked_up'] };
      else if (status === 'offline') where.payment_method = 'offline_payment';
      else where.order_status = status;
    }
    if (zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId)) where.zone_id = BigInt(zoneId);
    if (storeId && storeId !== 'all' && /^\d+$/.test(storeId)) where.store_id = BigInt(storeId);
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) where.module_id = BigInt(moduleId);
    if (orderType && orderType !== 'all') where.order_type = orderType;
    if (fromDate || toDate) {
      where.created_at = {};
      if (fromDate) where.created_at.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        where.created_at.lte = end;
      }
    }
    if (search && /^\d+$/.test(search.trim())) {
      where.id = BigInt(search.trim());
    } else if (search && search.trim()) {
      const matchedUsers = await this.prisma.users.findMany({
        where: {
          OR: [
            { f_name: { contains: search.trim(), mode: 'insensitive' } },
            { l_name: { contains: search.trim(), mode: 'insensitive' } },
            { phone: { contains: search.trim(), mode: 'insensitive' } },
          ],
        },
        select: { id: true },
        take: 50,
      });
      where.user_id = { in: matchedUsers.map((u) => u.id) };
    }
    const [total, orders] = await Promise.all([
      this.prisma.orders.count({ where }),
      this.prisma.orders.findMany({ where, take, skip, orderBy: { id: 'desc' } }),
    ]);

    const userIds = [...new Set(orders.map((o) => o.user_id).filter(Boolean))] as bigint[];
    const storeIds = [...new Set(orders.map((o) => o.store_id).filter(Boolean))] as bigint[];
    const orderIds = orders.map((o) => o.id);

    const [users, stores, qtyGroups] = await Promise.all([
      userIds.length
        ? this.prisma.users.findMany({
            where: { id: { in: userIds } },
            select: { id: true, f_name: true, l_name: true, phone: true },
          })
        : [],
      storeIds.length
        ? this.prisma.stores.findMany({
            where: { id: { in: storeIds } },
            select: { id: true, name: true },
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

    const userMap = new Map(users.map((u) => [String(u.id), u]));
    const storeMap = new Map(stores.map((s) => [String(s.id), s.name]));
    const qtyMap = new Map(qtyGroups.map((q) => [String(q.order_id), q._sum.quantity ?? 1]));

    const data = orders.map((o) => {
      const u = o.user_id ? userMap.get(String(o.user_id)) : null;
      return {
        ...o,
        customer_name: u ? `${u.f_name || ''} ${u.l_name || ''}`.trim() || 'Customer' : 'Walk-in Customer',
        customer_phone: u?.phone || '-',
        store_name: o.store_id ? storeMap.get(String(o.store_id)) || `Store #${o.store_id}` : '-',
        item_quantity: qtyMap.get(String(o.id)) ?? 1,
      };
    });

    return { total, page: Number(page) || 1, limit: take, data };
  }

  @Get('order/details/:id')
  async orderDetails(@Param('id') id: string) {
    const orderId = BigInt(id);
    const [order, details] = await Promise.all([
      this.prisma.orders.findUnique({ where: { id: orderId } }),
      this.prisma.order_details.findMany({ where: { order_id: orderId } }),
    ]);
    if (!order) throw new NotFoundException('Order not found');
    const [customer, store, deliveryMan, customerOrdersCount, storeOrdersCount] = await Promise.all([
      order.user_id ? this.prisma.users.findUnique({ where: { id: order.user_id } }) : null,
      order.store_id ? this.prisma.stores.findUnique({ where: { id: order.store_id } }) : null,
      order.delivery_man_id
        ? this.prisma.delivery_men.findUnique({ where: { id: order.delivery_man_id } })
        : null,
      order.user_id ? this.prisma.orders.count({ where: { user_id: order.user_id } }) : 0,
      order.store_id ? this.prisma.orders.count({ where: { store_id: order.store_id } }) : 0,
    ]);
    return {
      order,
      details,
      customer,
      store,
      delivery_man: deliveryMan,
      customer_orders_count: customerOrdersCount,
      store_orders_count: storeOrdersCount,
    };
  }

  @Get('order/cancel-reasons')
  async listOrderCancelReasons(@Query('user_type') userType?: string) {
    const where: any = { status: 1 };
    if (userType) where.user_type = userType;
    let data = await this.prisma.order_cancel_reasons.findMany({ where, orderBy: { id: 'desc' } });
    if (!data.length && userType) {
      data = await this.prisma.order_cancel_reasons.findMany({ where: { status: 1 }, orderBy: { id: 'desc' } });
    }
    return { total: data.length, data };
  }

  @Put('order/status/:id')
  async updateOrderStatus(
    @Param('id') id: string,
    @Body() body: { order_status: string; cancellation_reason?: string; canceled_by?: string },
  ) {
    const now = new Date();
    const data: any = { order_status: body.order_status, updated_at: now };
    if (body.order_status === 'confirmed') data.confirmed = now;
    if (body.order_status === 'processing') data.processing = now;
    if (body.order_status === 'handover') data.handover = now;
    if (body.order_status === 'picked_up') data.picked_up = now;
    if (body.order_status === 'delivered') data.delivered = now;
    if (body.order_status === 'canceled') {
      data.canceled = now;
      if (body.cancellation_reason) data.cancellation_reason = body.cancellation_reason;
      data.canceled_by = body.canceled_by || 'admin';
    }
    const updated = await this.prisma.orders.update({
      where: { id: BigInt(id) },
      data,
    });
    return { message: 'Order status updated', order: updated };
  }

  @Put('order/payment-status/:id')
  async updatePaymentStatus(@Param('id') id: string, @Body() body: { payment_status: string }) {
    const updated = await this.prisma.orders.update({
      where: { id: BigInt(id) },
      data: { payment_status: body.payment_status, updated_at: new Date() },
    });
    return { message: 'Payment status updated', order: updated };
  }

  @Put('order/assign-delivery-man/:id')
  async assignDeliveryMan(@Param('id') id: string, @Body() body: { delivery_man_id: number }) {
    const updated = await this.prisma.orders.update({
      where: { id: BigInt(id) },
      data: { delivery_man_id: BigInt(body.delivery_man_id), updated_at: new Date() },
    });
    return { message: 'Delivery man assigned', order: updated };
  }

  @Put('order/reference/:id')
  async updateOrderReference(@Param('id') id: string, @Body() body: { transaction_reference: string }) {
    const updated = await this.prisma.orders.update({
      where: { id: BigInt(id) },
      data: { transaction_reference: body.transaction_reference || null, updated_at: new Date() },
    });
    return { message: 'Reference code updated', order: updated };
  }

  @Put('order/address/:id')
  async updateOrderAddress(@Param('id') id: string, @Body() body: any) {
    const updated = await this.prisma.orders.update({
      where: { id: BigInt(id) },
      data: { delivery_address: JSON.stringify(body), updated_at: new Date() },
    });
    return { message: 'Delivery address updated', order: updated };
  }

  @Put('order/verify-offline/:id')
  async verifyOfflineOrder(@Param('id') id: string, @Body() body: { status: 'verified' | 'denied' }) {
    const now = new Date();
    const updated = await this.prisma.orders.update({
      where: { id: BigInt(id) },
      data:
        body.status === 'verified'
          ? { payment_status: 'paid', order_status: 'confirmed', confirmed: now, updated_at: now }
          : { payment_status: 'unpaid', order_status: 'canceled', canceled: now, updated_at: now },
    });
    return { message: `Offline payment ${body.status}`, order: updated };
  }

  @Put('order/items/:id')
  async updateOrderItems(
    @Param('id') id: string,
    @Body() body: { items: Array<{ id?: number; item_id: number; quantity: number; price: number; discount_on_item?: number; item_details?: string }> },
  ) {
    const orderId = BigInt(id);
    const order = await this.prisma.orders.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    const list = Array.isArray(body.items) ? body.items.filter((x) => Number(x.quantity) > 0) : [];
    if (!list.length) throw new BadRequestException('Order must contain at least one item');

    const now = new Date();
    await this.prisma.order_details.deleteMany({ where: { order_id: orderId } });
    let itemsSubtotal = 0;
    let totalDiscount = 0;
    for (const it of list) {
      const qty = Math.max(1, Number(it.quantity));
      const price = Number(it.price || 0);
      const disc = Number(it.discount_on_item || 0);
      itemsSubtotal += price * qty;
      totalDiscount += disc * qty;
      await this.prisma.order_details.create({
        data: {
          order_id: orderId,
          item_id: BigInt(it.item_id),
          item_details: it.item_details || JSON.stringify({ id: it.item_id, name: `Item #${it.item_id}`, price }),
          quantity: qty,
          price,
          discount_on_item: disc,
          tax_amount: 0,
          created_at: now,
          updated_at: now,
        },
      });
    }

    const netTotal = Math.max(
      0,
      itemsSubtotal -
        totalDiscount -
        Number(order.coupon_discount_amount || 0) +
        Number(order.total_tax_amount || 0) +
        Number(order.delivery_charge || 0) +
        Number(order.dm_tips || 0) +
        Number(order.additional_charge || 0),
    );

    const updated = await this.prisma.orders.update({
      where: { id: orderId },
      data: {
        order_amount: Math.round(netTotal * 100) / 100,
        store_discount_amount: totalDiscount,
        edited: 1,
        updated_at: now,
      },
    });
    return { message: 'Order items updated', order: updated };
  }

  // ==================== REAL-TIME POPUP POLLING (Laravel SystemController@store_data) ====================
  @Get('get-store-data')
  async getStoreData() {
    const [uncheckedStoreOrder, uncheckedParcelOrder, latestPendingStore, pendingStoreCount] = await Promise.all([
      this.prisma.orders.findFirst({
        where: { checked: 0, order_type: { not: 'parcel' } },
        orderBy: { id: 'desc' },
        select: { id: true, module_id: true },
      }),
      this.prisma.orders.findFirst({
        where: { checked: 0, order_type: 'parcel' },
        orderBy: { id: 'desc' },
        select: { id: true, module_id: true },
      }),
      this.prisma.stores.findFirst({
        where: { status: 0 },
        orderBy: { id: 'desc' },
        select: { id: true, name: true, module_id: true },
      }),
      this.prisma.stores.count({ where: { status: 0 } }),
    ]);

    let newOrder = 0;
    let type = 'store_order';
    let moduleId = 0;
    let orderId = 0;

    if (uncheckedStoreOrder) {
      newOrder = 1;
      type = 'store_order';
      moduleId = Number(uncheckedStoreOrder.module_id || 0);
      orderId = Number(uncheckedStoreOrder.id);
    } else if (uncheckedParcelOrder) {
      newOrder = 1;
      type = 'parcel';
      moduleId = Number(uncheckedParcelOrder.module_id || 0);
      orderId = Number(uncheckedParcelOrder.id);
    }

    return {
      success: 1,
      data: {
        new_order: newOrder,
        order_id: orderId,
        type,
        module_id: moduleId,
        pending_store_count: pendingStoreCount,
        latest_pending_store_id: latestPendingStore ? Number(latestPendingStore.id) : 0,
        latest_pending_store_name: latestPendingStore?.name || '',
        latest_pending_store_module_id: latestPendingStore ? Number(latestPendingStore.module_id || 0) : 0,
      },
    };
  }

  @Post('mark-orders-checked')
  async markOrdersChecked() {
    await this.prisma.orders.updateMany({
      where: { checked: 0 },
      data: { checked: 1 },
    });
    return { message: 'Orders marked as checked' };
  }

  // ==================== ITEMS (100% Laravel ItemController Parity) ====================
  @Get('item/list')
  async listItems(
    @Query('search') search?: string,
    @Query('store_id') storeId?: string,
    @Query('category_id') categoryId?: string,
    @Query('sub_category_id') subCategoryId?: string,
    @Query('module_id') moduleId?: string,
    @Query('low_stock') lowStock?: string,
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string,
    @Query('start_id') startId?: string,
    @Query('end_id') endId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const take = Math.min(Number(limit) || 25, 1000);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
    const where: any = {};
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        ...(/^\d+$/.test(q) ? [{ id: BigInt(q) }] : []),
      ];
    }
    if (storeId && /^\d+$/.test(storeId)) where.store_id = BigInt(storeId);
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) where.module_id = BigInt(moduleId);
    if (subCategoryId && /^\d+$/.test(subCategoryId)) {
      where.category_id = BigInt(subCategoryId);
    } else if (categoryId && /^\d+$/.test(categoryId)) {
      const catBig = BigInt(categoryId);
      const childCats = await this.prisma.categories.findMany({
        where: { parent_id: Number(categoryId) },
        select: { id: true },
      });
      where.category_id = { in: [catBig, ...childCats.map((c) => c.id)] };
    }
    if (lowStock === '1') where.stock = { lte: 10 };
    if (fromDate || toDate) {
      where.created_at = {};
      if (fromDate) where.created_at.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        where.created_at.lte = end;
      }
    }
    if (startId && /^\d+$/.test(startId)) where.id = { ...(where.id || {}), gte: BigInt(startId) };
    if (endId && /^\d+$/.test(endId)) where.id = { ...(where.id || {}), lte: BigInt(endId) };

    const [total, rows, languages] = await Promise.all([
      this.prisma.items.count({ where }),
      this.prisma.items.findMany({ where, take, skip, orderBy: { id: 'desc' } }),
      this.getBannerLanguages(),
    ]);

    const catIds = [...new Set(rows.map((i) => i.category_id).filter(Boolean))] as bigint[];
    const storeIds = [...new Set(rows.map((i) => i.store_id).filter(Boolean))] as bigint[];
    const unitIds = [...new Set(rows.map((i) => i.unit_id).filter(Boolean))] as bigint[];

    const [cats, stores, units, zones] = await Promise.all([
      catIds.length ? this.prisma.categories.findMany({ where: { id: { in: catIds } }, select: { id: true, name: true } }) : [],
      storeIds.length ? this.prisma.stores.findMany({ where: { id: { in: storeIds } }, select: { id: true, name: true, zone_id: true } }) : [],
      unitIds.length ? this.prisma.units.findMany({ where: { id: { in: unitIds } }, select: { id: true, unit: true } }) : [],
      this.prisma.zones.findMany({ select: { id: true, name: true } }),
    ]);

    const catMap = new Map(cats.map((c) => [String(c.id), c.name]));
    const storeMap = new Map(stores.map((s) => [String(s.id), s]));
    const unitMap = new Map(units.map((u) => [String(u.id), u.unit]));
    const zoneMap = new Map(zones.map((z) => [String(z.id), z.name]));

    const data = rows.map((it) => {
      const st = storeMap.get(String(it.store_id));
      return {
        ...it,
        price: Number(it.price || 0),
        discount: Number(it.discount || 0),
        tax: Number(it.tax || 0),
        category_name: it.category_id ? catMap.get(String(it.category_id)) || '-' : '-',
        store_name: st?.name || 'Store deleted!',
        zone_name: st?.zone_id ? zoneMap.get(String(st.zone_id)) || '-' : '-',
        unit_name: it.unit_id ? unitMap.get(String(it.unit_id)) || 'Unit' : 'BAG',
      };
    });

    return { total, page: Number(page) || 1, limit: take, languages, data };
  }

  @Get('item/details/:id')
  async getItemDetails(@Param('id') id: string) {
    const item = await this.prisma.items.findUnique({ where: { id: BigInt(id) } });
    if (!item) throw new NotFoundException('Item not found');

    const [store, category, unit, translations, reviews, languages] = await Promise.all([
      this.prisma.stores.findUnique({
        where: { id: item.store_id },
        select: { id: true, name: true, zone_id: true, logo: true, phone: true, email: true },
      }),
      item.category_id
        ? this.prisma.categories.findUnique({ where: { id: item.category_id }, select: { id: true, name: true, parent_id: true, position: true } })
        : Promise.resolve(null),
      item.unit_id
        ? this.prisma.units.findUnique({ where: { id: item.unit_id }, select: { id: true, unit: true } })
        : Promise.resolve(null),
      this.prisma.translations.findMany({
        where: { translationable_type: 'App\\Models\\Item', translationable_id: item.id },
      }),
      this.prisma.reviews.findMany({
        where: { item_id: item.id },
        orderBy: { id: 'desc' },
        take: 100,
      }),
      this.getBannerLanguages(),
    ]);

    let parentCategory: any = null;
    if (category?.position === 1 && category.parent_id) {
      parentCategory = await this.prisma.categories.findUnique({
        where: { id: BigInt(category.parent_id) },
        select: { id: true, name: true },
      });
    }

    let zoneName = '';
    if (store?.zone_id) {
      const z = await this.prisma.zones.findUnique({ where: { id: store.zone_id }, select: { name: true } });
      zoneName = z?.name || '';
    }

    const userIds = [...new Set(reviews.map((r) => r.user_id).filter(Boolean))] as bigint[];
    const users = userIds.length
      ? await this.prisma.users.findMany({
          where: { id: { in: userIds } },
          select: { id: true, f_name: true, l_name: true, phone: true, image: true },
        })
      : [];
    const userMap = new Map(users.map((u) => [String(u.id), u]));

    const ratingCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<number, number>;
    let ratingSum = 0;
    const enrichedReviews = reviews.map((r) => {
      const rt = Math.min(5, Math.max(1, Math.round(Number(r.rating || 5))));
      ratingCounts[rt] = (ratingCounts[rt] || 0) + 1;
      ratingSum += Number(r.rating || 0);
      const u = r.user_id ? userMap.get(String(r.user_id)) : null;
      return {
        ...r,
        customer_name: u ? `${u.f_name || ''} ${u.l_name || ''}`.trim() || 'Customer' : 'Customer',
        customer_phone: u?.phone || '',
      };
    });

    const nameTrans: Record<string, string> = {};
    const descTrans: Record<string, string> = {};
    for (const t of translations) {
      if (!t.locale) continue;
      if (t.key === 'name') nameTrans[t.locale] = t.value || '';
      if (t.key === 'description') descTrans[t.locale] = t.value || '';
    }

    return {
      data: {
        ...item,
        price: Number(item.price || 0),
        discount: Number(item.discount || 0),
        tax: Number(item.tax || 0),
        store_name: store?.name || '',
        store_text: store ? (zoneName ? `${store.name} (${zoneName})` : store.name) : '',
        category_name: parentCategory ? parentCategory.name : category?.name || '-',
        sub_category_name: parentCategory ? category?.name || '' : '',
        main_category_id: parentCategory ? Number(parentCategory.id) : category ? Number(category.id) : '',
        sub_category_id: parentCategory && category ? Number(category.id) : '',
        unit_name: unit?.unit || 'BAG',
        name_translations: nameTrans,
        description_translations: descTrans,
        reviews: enrichedReviews,
        review_count: reviews.length,
        avg_rating: reviews.length ? Number((ratingSum / reviews.length).toFixed(1)) : Number(item.avg_rating || 0),
        rating_counts: ratingCounts,
      },
      languages,
    };
  }

  @Post('item/store')
  @UseInterceptors(FileInterceptor('image'))
  async createItem(@Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const name = String(body.name ?? '').trim();
    if (!name) throw new BadRequestException('Default name is required!');
    if (!body.store_id) throw new BadRequestException('Please select a store');

    const now = new Date();
    let imageName = body.image || 'def.png';
    if (file) {
      const ext = extname(file.originalname) || '.png';
      imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'product');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
    }

    const catIdsArr: Array<{ id: string; position: number }> = [];
    if (body.category_id) catIdsArr.push({ id: String(body.category_id), position: 1 });
    if (body.sub_category_id) catIdsArr.push({ id: String(body.sub_category_id), position: 2 });
    const finalCatId = body.sub_category_id || body.category_id || null;

    const item = await this.prisma.items.create({
      data: {
        name,
        description: body.description || '',
        image: imageName,
        category_id: finalCatId ? BigInt(finalCatId) : null,
        category_ids: catIdsArr.length ? JSON.stringify(catIdsArr) : '[]',
        variations: body.variations || '[]',
        choice_options: body.choice_options || '[]',
        attributes: body.attributes || '[]',
        store_id: BigInt(body.store_id || 1),
        module_id: BigInt(body.module_id || 2),
        unit_id: body.unit_id ? BigInt(body.unit_id) : null,
        price: Number(body.price || 0),
        tax: Number(body.tax || 0),
        tax_type: body.tax_type || 'percent',
        discount: Number(body.discount || 0),
        discount_type: body.discount_type || 'percent',
        stock: Number(body.stock ?? 100),
        maximum_cart_quantity: body.maximum_cart_quantity ? Number(body.maximum_cart_quantity) : null,
        veg: Number(body.veg ?? 0),
        organic: Number(body.organic ?? 0),
        recommended: Number(body.recommended ?? 0),
        status: Number(body.status ?? 1),
        created_at: now,
        updated_at: now,
      },
    });

    const nameTrans = this.parseTranslationsPayload(body.name_translations);
    const descTrans = this.parseTranslationsPayload(body.description_translations);
    for (const [locale, val] of Object.entries(nameTrans)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: { translationable_type: 'App\\Models\\Item', translationable_id: item.id, locale, key: 'name', value: text, created_at: now, updated_at: now },
        });
      }
    }
    for (const [locale, val] of Object.entries(descTrans)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: { translationable_type: 'App\\Models\\Item', translationable_id: item.id, locale, key: 'description', value: text, created_at: now, updated_at: now },
        });
      }
    }

    return { message: 'Item added successfully', item };
  }

  @Put('item/update/:id')
  @UseInterceptors(FileInterceptor('image'))
  async updateItem(@Param('id') id: string, @Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const now = new Date();
    const data: any = { updated_at: now };
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.description !== undefined) data.description = body.description;
    if (body.price !== undefined) data.price = Number(body.price);
    if (body.discount !== undefined) data.discount = Number(body.discount);
    if (body.discount_type !== undefined) data.discount_type = body.discount_type;
    if (body.stock !== undefined) data.stock = Number(body.stock);
    if (body.sub_category_id || body.category_id) {
      const catIdsArr: Array<{ id: string; position: number }> = [];
      if (body.category_id) catIdsArr.push({ id: String(body.category_id), position: 1 });
      if (body.sub_category_id) catIdsArr.push({ id: String(body.sub_category_id), position: 2 });
      data.category_id = BigInt(body.sub_category_id || body.category_id);
      if (catIdsArr.length) data.category_ids = JSON.stringify(catIdsArr);
    }
    if (body.store_id) data.store_id = BigInt(body.store_id);
    if (body.unit_id) data.unit_id = BigInt(body.unit_id);
    if (body.maximum_cart_quantity !== undefined && body.maximum_cart_quantity !== '') {
      data.maximum_cart_quantity = Number(body.maximum_cart_quantity);
    }
    if (body.variations !== undefined) data.variations = body.variations;
    if (body.choice_options !== undefined) data.choice_options = body.choice_options;
    if (body.attributes !== undefined) data.attributes = body.attributes;
    if (body.status !== undefined) data.status = Number(body.status);
    if (body.recommended !== undefined) data.recommended = Number(body.recommended);
    if (body.organic !== undefined) data.organic = Number(body.organic);

    if (file) {
      const ext = extname(file.originalname) || '.png';
      const imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'product');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
      data.image = imageName;
    }

    const item = await this.prisma.items.update({ where: { id: BigInt(id) }, data });

    const syncTrans = async (key: 'name' | 'description', raw: any) => {
      if (raw === undefined) return;
      const map = this.parseTranslationsPayload(raw);
      for (const [locale, val] of Object.entries(map)) {
        if (locale === 'default') continue;
        const text = String(val ?? '').trim();
        const existing = await this.prisma.translations.findFirst({
          where: { translationable_type: 'App\\Models\\Item', translationable_id: item.id, locale, key },
        });
        if (existing) {
          if (text) await this.prisma.translations.update({ where: { id: existing.id }, data: { value: text, updated_at: now } });
          else await this.prisma.translations.delete({ where: { id: existing.id } });
        } else if (text) {
          await this.prisma.translations.create({
            data: { translationable_type: 'App\\Models\\Item', translationable_id: item.id, locale, key, value: text, created_at: now, updated_at: now },
          });
        }
      }
    };
    await Promise.all([
      syncTrans('name', body.name_translations),
      syncTrans('description', body.description_translations),
    ]);

    return { message: 'Item updated successfully', item };
  }

  @Post('item/bulk-import')
  async bulkImportItems(@Body() body: { mode?: 'new' | 'update'; rows: any[]; module_id?: number }) {
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    if (!rows.length) throw new BadRequestException('No rows found to import');
    const now = new Date();
    let imported = 0;
    for (const r of rows) {
      const name = String(r?.name || r?.Name || '').trim();
      if (!name) continue;
      if (body.mode === 'update' && r.id && /^\d+$/.test(String(r.id))) {
        await this.prisma.items.updateMany({
          where: { id: BigInt(r.id) },
          data: {
            name,
            description: String(r.description || ''),
            price: Number(r.price || 0),
            discount: Number(r.discount || 0),
            discount_type: r.discount_type || 'percent',
            stock: Number(r.stock ?? 100),
            status: Number(r.status ?? 1),
            updated_at: now,
          },
        });
        imported++;
      } else {
        await this.prisma.items.create({
          data: {
            name,
            description: String(r.description || ''),
            image: r.image || 'def.png',
            category_id: r.category_id && /^\d+$/.test(String(r.category_id)) ? BigInt(r.category_id) : null,
            store_id: BigInt(r.store_id && /^\d+$/.test(String(r.store_id)) ? r.store_id : 1),
            module_id: BigInt(r.module_id && /^\d+$/.test(String(r.module_id)) ? r.module_id : body.module_id || 2),
            unit_id: r.unit_id && /^\d+$/.test(String(r.unit_id)) ? BigInt(r.unit_id) : null,
            price: Number(r.price || 0),
            discount: Number(r.discount || 0),
            discount_type: r.discount_type || 'percent',
            stock: Number(r.stock ?? 100),
            status: Number(r.status ?? 1),
            created_at: now,
            updated_at: now,
          },
        });
        imported++;
      }
    }
    return { message: `${imported} items ${body.mode === 'update' ? 'updated' : 'imported'} successfully`, imported };
  }

  @Patch('item/status/:id')
  async toggleItemStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const item = await this.prisma.items.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Item status updated', item };
  }

  @Delete('item/delete/:id')
  async deleteItem(@Param('id') id: string) {
    const targetId = BigInt(id);
    await this.prisma.translations.deleteMany({
      where: { translationable_type: 'App\\Models\\Item', translationable_id: targetId },
    });
    await this.prisma.items.delete({ where: { id: targetId } });
    return { message: 'Item deleted successfully' };
  }

  // ==================== CATEGORIES (100% Laravel CategoryController Parity) ====================
  @Get('category/list')
  async listCategories(
    @Query('search') search?: string,
    @Query('position') position?: string,
    @Query('module_id') moduleId?: string,
    @Query('status') status?: string,
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string,
    @Query('start_id') startId?: string,
    @Query('end_id') endId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '100',
  ) {
    const take = Math.min(Number(limit) || 100, 1000);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
    const where: any = {};
    if (search?.trim()) where.name = { contains: search.trim(), mode: 'insensitive' };
    if (position !== undefined && position !== '') where.position = Number(position);
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) where.module_id = BigInt(moduleId);
    if (status !== undefined && status !== '') where.status = Number(status);
    if (fromDate || toDate) {
      where.created_at = {};
      if (fromDate) where.created_at.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        where.created_at.lte = end;
      }
    }
    if (startId && /^\d+$/.test(startId)) {
      where.id = { ...(where.id || {}), gte: BigInt(startId) };
    }
    if (endId && /^\d+$/.test(endId)) {
      where.id = { ...(where.id || {}), lte: BigInt(endId) };
    }

    const [total, rows, parents, languages] = await Promise.all([
      this.prisma.categories.count({ where }),
      this.prisma.categories.findMany({
        where,
        include: { modules: { select: { id: true, module_name: true } } },
        take,
        skip,
        orderBy: [{ priority: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.categories.findMany({ where: { position: 0 }, select: { id: true, name: true } }),
      this.getBannerLanguages(),
    ]);
    const parentMap = new Map(parents.map((p) => [Number(p.id), p.name]));
    const data = rows.map((c) => ({
      ...c,
      module_name: c.modules?.module_name || '',
      parent_name: c.parent_id ? parentMap.get(c.parent_id) || 'Invalid Category' : '-',
    }));
    return { total, page: Number(page) || 1, limit: take, languages, data };
  }

  @Get('category/edit/:id')
  async getCategoryById(@Param('id') id: string) {
    const cat = await this.prisma.categories.findUnique({ where: { id: BigInt(id) } });
    if (!cat) throw new NotFoundException('Category not found');
    const [translations, languages] = await Promise.all([
      this.prisma.translations.findMany({
        where: {
          translationable_type: 'App\\Models\\Category',
          translationable_id: cat.id,
          key: 'name',
        },
      }),
      this.getBannerLanguages(),
    ]);
    const transMap: Record<string, string> = {};
    for (const t of translations) {
      if (t.locale) transMap[t.locale] = t.value || '';
    }
    return { data: { ...cat, translations: transMap }, languages };
  }

  @Post('category/store')
  @UseInterceptors(FileInterceptor('image'))
  async createCategory(@Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const name = String(body.name ?? '').trim();
    if (!name) throw new BadRequestException('Default name is required!');
    const position = Number(body.position || 0);
    const parentId = position === 1 ? Number(body.parent_id || 0) : 0;
    if (position === 1 && !parentId) throw new BadRequestException('Please select a main category');

    const now = new Date();
    let imageName = body.image || 'def.png';
    if (file) {
      const ext = extname(file.originalname) || '.png';
      imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'category');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
    }
    const category = await this.prisma.categories.create({
      data: {
        name,
        image: imageName,
        parent_id: parentId,
        position,
        priority: Number(body.priority || 0),
        module_id: BigInt(body.module_id || 2),
        status: Number(body.status ?? 1),
        featured: Number(body.featured ?? 0),
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        created_at: now,
        updated_at: now,
      },
    });
    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Category',
            translationable_id: category.id,
            locale,
            key: 'name',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }
    return { message: 'Category added successfully', category };
  }

  @Put('category/update/:id')
  @UseInterceptors(FileInterceptor('image'))
  async updateCategory(@Param('id') id: string, @Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const now = new Date();
    const data: any = { updated_at: now };
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) throw new BadRequestException('Default name is required!');
      data.name = name;
      data.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    }
    if (body.priority !== undefined) data.priority = Number(body.priority);
    if (body.status !== undefined) data.status = Number(body.status);
    if (body.featured !== undefined) data.featured = Number(body.featured);
    if (body.parent_id !== undefined) data.parent_id = Number(body.parent_id);
    if (file) {
      const ext = extname(file.originalname) || '.png';
      const imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'category');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
      data.image = imageName;
    }
    const category = await this.prisma.categories.update({ where: { id: BigInt(id) }, data });

    if (body.translations !== undefined) {
      const translations = this.parseTranslationsPayload(body.translations);
      for (const [locale, val] of Object.entries(translations)) {
        if (locale === 'default') continue;
        const text = String(val ?? '').trim();
        const existing = await this.prisma.translations.findFirst({
          where: {
            translationable_type: 'App\\Models\\Category',
            translationable_id: category.id,
            locale,
            key: 'name',
          },
        });
        if (existing) {
          if (text) await this.prisma.translations.update({ where: { id: existing.id }, data: { value: text, updated_at: now } });
          else await this.prisma.translations.delete({ where: { id: existing.id } });
        } else if (text) {
          await this.prisma.translations.create({
            data: {
              translationable_type: 'App\\Models\\Category',
              translationable_id: category.id,
              locale,
              key: 'name',
              value: text,
              created_at: now,
              updated_at: now,
            },
          });
        }
      }
    }
    return { message: 'Category updated successfully', category };
  }

  @Post('category/bulk-import')
  async bulkImportCategories(@Body() body: { mode: 'new' | 'update'; module_id?: number; rows: any[] }) {
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (!rows.length) throw new BadRequestException('No rows found to import');
    const now = new Date();
    const defaultMod = BigInt(body.module_id || 2);
    let count = 0;

    for (const r of rows) {
      const name = String(r.name || r.Name || '').trim();
      if (!name) continue;
      if (body.mode === 'update' && r.id && /^\d+$/.test(String(r.id))) {
        await this.prisma.categories.updateMany({
          where: { id: BigInt(r.id) },
          data: {
            name,
            parent_id: Number(r.parent_id ?? 0),
            position: Number(r.position ?? 0),
            priority: Number(r.priority ?? 0),
            status: Number(r.status ?? 1),
            updated_at: now,
          },
        });
        count++;
      } else {
        await this.prisma.categories.create({
          data: {
            name,
            image: String(r.image || 'def.png'),
            parent_id: Number(r.parent_id ?? 0),
            position: Number(r.position ?? 0),
            priority: Number(r.priority ?? 0),
            status: Number(r.status ?? 1),
            featured: Number(r.featured ?? 0),
            module_id: r.module_id && /^\d+$/.test(String(r.module_id)) ? BigInt(r.module_id) : defaultMod,
            slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            created_at: now,
            updated_at: now,
          },
        });
        count++;
      }
    }
    return { message: `${count} categories ${body.mode === 'update' ? 'updated' : 'imported'} successfully`, count };
  }

  @Patch('category/status/:id')
  async toggleCategoryStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const category = await this.prisma.categories.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Category status updated', category };
  }

  @Delete('category/delete/:id')
  async deleteCategory(@Param('id') id: string) {
    const targetId = BigInt(id);
    await this.prisma.translations.deleteMany({
      where: { translationable_type: 'App\\Models\\Category', translationable_id: targetId },
    });
    await this.prisma.categories.delete({ where: { id: targetId } });
    return { message: 'Category deleted successfully' };
  }

  // ==================== BRANDS (100% Laravel BrandController Parity) ====================
  @Get('brand/list')
  async listBrands(
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(200, Math.max(1, Number(limit) || 25));
    const where: any = search?.trim()
      ? { name: { contains: search.trim(), mode: 'insensitive' } }
      : {};
    const [total, rows, counts, languages] = await Promise.all([
      this.prisma.brands.count({ where }),
      this.prisma.brands.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (p - 1) * l,
        take: l,
      }),
      this.prisma.ecommerce_item_details.groupBy({
        by: ['brand_id'],
        where: { brand_id: { not: null } },
        _count: { brand_id: true },
      }),
      this.getBannerLanguages(),
    ]);
    const countMap = new Map(counts.map((c) => [String(c.brand_id), c._count.brand_id]));
    const data = rows.map((b) => ({
      ...b,
      total_products: countMap.get(String(b.id)) ?? 0,
    }));
    return { total, page: p, limit: l, languages, data };
  }

  @Get('brand/edit/:id')
  async getBrandById(@Param('id') id: string) {
    const brand = await this.prisma.brands.findUnique({ where: { id: BigInt(id) } });
    if (!brand) throw new NotFoundException('Brand not found');
    const [translations, languages] = await Promise.all([
      this.prisma.translations.findMany({
        where: {
          translationable_type: 'App\\Models\\Brand',
          translationable_id: brand.id,
          key: 'name',
        },
      }),
      this.getBannerLanguages(),
    ]);
    const transMap: Record<string, string> = {};
    for (const t of translations) {
      if (t.locale) transMap[t.locale] = t.value || '';
    }
    return { data: { ...brand, translations: transMap }, languages };
  }

  @Post('brand/quick-store')
  @UseInterceptors(FileInterceptor('image'))
  async quickCreateBrand(@Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const name = String(body.name ?? '').trim();
    if (!name) throw new BadRequestException('Default name is required!');
    if (name.length > 191) throw new BadRequestException('Name must not exceed 191 characters');

    const now = new Date();
    let imageName = 'def.png';
    if (file) {
      const ext = extname(file.originalname) || '.png';
      imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'brand');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
    }
    const brand = await this.prisma.brands.create({
      data: {
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        image: imageName,
        status: 1,
        created_at: now,
        updated_at: now,
      },
    });
    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Brand',
            translationable_id: brand.id,
            locale,
            key: 'name',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }
    return { message: 'Brand added successfully', brand };
  }

  @Put('brand/update/:id')
  @UseInterceptors(FileInterceptor('image'))
  async updateBrand(@Param('id') id: string, @Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const name = String(body.name ?? '').trim();
    if (!name) throw new BadRequestException('Default name is required!');
    const now = new Date();
    const data: any = {
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      updated_at: now,
    };
    if (file) {
      const ext = extname(file.originalname) || '.png';
      const imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'brand');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
      data.image = imageName;
    }
    const brand = await this.prisma.brands.update({ where: { id: BigInt(id) }, data });
    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      if (locale === 'default') continue;
      const text = String(val ?? '').trim();
      const existing = await this.prisma.translations.findFirst({
        where: {
          translationable_type: 'App\\Models\\Brand',
          translationable_id: brand.id,
          locale,
          key: 'name',
        },
      });
      if (existing) {
        if (text) await this.prisma.translations.update({ where: { id: existing.id }, data: { value: text, updated_at: now } });
        else await this.prisma.translations.delete({ where: { id: existing.id } });
      } else if (text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Brand',
            translationable_id: brand.id,
            locale,
            key: 'name',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }
    return { message: 'Brand updated successfully', brand };
  }

  // ==================== ATTRIBUTES (100% Laravel AttributeController Parity) & UNITS ====================
  @Get('attribute/list')
  async listAttributes(
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(1000, Math.max(1, Number(limit) || 25));
    const where: any = search?.trim()
      ? { name: { contains: search.trim(), mode: 'insensitive' } }
      : {};
    const [total, data, languages] = await Promise.all([
      this.prisma.attributes.count({ where }),
      this.prisma.attributes.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (p - 1) * l,
        take: l,
      }),
      this.getBannerLanguages(),
    ]);
    return { total, page: p, limit: l, languages, data };
  }

  @Get('attribute/edit/:id')
  async getAttributeById(@Param('id') id: string) {
    const attr = await this.prisma.attributes.findUnique({ where: { id: BigInt(id) } });
    if (!attr) throw new NotFoundException('Attribute not found');
    const [translations, languages] = await Promise.all([
      this.prisma.translations.findMany({
        where: {
          translationable_type: 'App\\Models\\Attribute',
          translationable_id: attr.id,
          key: 'name',
        },
      }),
      this.getBannerLanguages(),
    ]);
    const transMap: Record<string, string> = {};
    for (const t of translations) {
      if (t.locale) transMap[t.locale] = t.value || '';
    }
    return { data: { ...attr, translations: transMap }, languages };
  }

  @Post('attribute/store')
  async createAttribute(@Body() body: { name: string; translations?: Record<string, string> }) {
    const name = String(body.name ?? '').trim();
    if (!name) throw new BadRequestException('Default name is required!');
    const now = new Date();
    const attribute = await this.prisma.attributes.create({
      data: { name, created_at: now, updated_at: now },
    });
    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Attribute',
            translationable_id: attribute.id,
            locale,
            key: 'name',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }
    return { message: 'Attribute added successfully', attribute };
  }

  @Put('attribute/update/:id')
  async updateAttribute(
    @Param('id') id: string,
    @Body() body: { name: string; translations?: Record<string, string> },
  ) {
    const name = String(body.name ?? '').trim();
    if (!name) throw new BadRequestException('Default name is required!');
    const now = new Date();
    const attribute = await this.prisma.attributes.update({
      where: { id: BigInt(id) },
      data: { name, updated_at: now },
    });
    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      if (locale === 'default') continue;
      const text = String(val ?? '').trim();
      const existing = await this.prisma.translations.findFirst({
        where: {
          translationable_type: 'App\\Models\\Attribute',
          translationable_id: attribute.id,
          locale,
          key: 'name',
        },
      });
      if (existing) {
        if (text) await this.prisma.translations.update({ where: { id: existing.id }, data: { value: text, updated_at: now } });
        else await this.prisma.translations.delete({ where: { id: existing.id } });
      } else if (text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Attribute',
            translationable_id: attribute.id,
            locale,
            key: 'name',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }
    return { message: 'Attribute updated successfully', attribute };
  }

  @Delete('attribute/delete/:id')
  async deleteAttribute(@Param('id') id: string) {
    const targetId = BigInt(id);
    await this.prisma.translations.deleteMany({
      where: { translationable_type: 'App\\Models\\Attribute', translationable_id: targetId },
    });
    await this.prisma.attributes.delete({ where: { id: targetId } });
    return { message: 'Attribute deleted successfully' };
  }

  @Get('unit/list')
  async listUnits(@Query('search') search?: string) {
    const where: any = search ? { unit: { contains: search, mode: 'insensitive' } } : {};
    const data = await this.prisma.units.findMany({ where, orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  @Post('unit/store')
  async createUnit(@Body() body: { unit: string }) {
    const now = new Date();
    const unit = await this.prisma.units.create({
      data: { unit: body.unit, created_at: now, updated_at: now },
    });
    return { message: 'Unit created', unit };
  }

  @Put('unit/update/:id')
  async updateUnit(@Param('id') id: string, @Body() body: { unit: string }) {
    const unit = await this.prisma.units.update({
      where: { id: BigInt(id) },
      data: { unit: body.unit, updated_at: new Date() },
    });
    return { message: 'Unit updated', unit };
  }

  @Delete('unit/delete/:id')
  async deleteUnit(@Param('id') id: string) {
    await this.prisma.units.delete({ where: { id: BigInt(id) } });
    return { message: 'Unit deleted' };
  }

  @Patch('brand/status/:id')
  async toggleBrandStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const brand = await this.prisma.brands.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Brand status updated', brand };
  }

  // ==================== STORES (100% Laravel VendorController Parity) ====================
  @Get('store/list')
  async listStores(
    @Query('search') search?: string,
    @Query('zone_id') zoneId?: string,
    @Query('module_id') moduleId?: string,
    @Query('tab') tab?: string,
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string,
    @Query('start_id') startId?: string,
    @Query('end_id') endId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const take = Math.min(Number(limit) || 25, 1000);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
    const baseModWhere: any = {};
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) baseModWhere.module_id = BigInt(moduleId);
    if (zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId)) baseModWhere.zone_id = BigInt(zoneId);

    const where: any = { ...baseModWhere };
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        ...(/^\d+$/.test(q) ? [{ id: BigInt(q) }] : []),
      ];
    }
    if (fromDate || toDate) {
      where.created_at = {};
      if (fromDate) where.created_at.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        where.created_at.lte = end;
      }
    }
    if (startId && /^\d+$/.test(startId)) where.id = { ...(where.id || {}), gte: BigInt(startId) };
    if (endId && /^\d+$/.test(endId)) where.id = { ...(where.id || {}), lte: BigInt(endId) };

    if (tab === 'pending') {
      const pendingVendors = await this.prisma.vendors.findMany({ where: { status: null }, select: { id: true } });
      const pIds = pendingVendors.map((v) => v.id);
      where.OR = [...(pIds.length ? [{ vendor_id: { in: pIds } }] : []), { status: 0, active: 1 }];
    } else if (tab === 'denied') {
      const deniedVendors = await this.prisma.vendors.findMany({ where: { status: 0 }, select: { id: true } });
      const dIds = deniedVendors.map((v) => v.id);
      where.OR = [...(dIds.length ? [{ vendor_id: { in: dIds } }] : []), { active: 0 }];
    } else if (tab === 'recommended') {
      where.featured = 1;
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [
      total,
      rows,
      allStores,
      activeStores,
      inactiveStores,
      newlyJoined,
      txCount,
      txAgg,
      withdrawAgg,
      zones,
      modules,
      languages,
    ] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({ where, take, skip, orderBy: { id: 'desc' } }),
      this.prisma.stores.count({ where: baseModWhere }),
      this.prisma.stores.count({ where: { ...baseModWhere, status: 1 } }),
      this.prisma.stores.count({ where: { ...baseModWhere, status: 0 } }),
      this.prisma.stores.count({ where: { ...baseModWhere, created_at: { gte: thirtyDaysAgo } } }),
      this.prisma.order_transactions.count(),
      this.prisma.order_transactions.aggregate({ _sum: { admin_commission: true } }),
      this.prisma.withdraw_requests.aggregate({ _sum: { amount: true } }),
      this.prisma.zones.findMany({ select: { id: true, name: true } }),
      this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
      this.getBannerLanguages(),
    ]);

    const vendorIds = [...new Set(rows.map((s) => s.vendor_id).filter(Boolean))] as bigint[];
    const storeIds = rows.map((s) => s.id);
    const [vendors, itemCounts] = await Promise.all([
      vendorIds.length
        ? this.prisma.vendors.findMany({
            where: { id: { in: vendorIds } },
            select: { id: true, f_name: true, l_name: true, phone: true, status: true },
          })
        : [],
      storeIds.length
        ? this.prisma.items.groupBy({
            by: ['store_id'],
            where: { store_id: { in: storeIds } },
            _count: { store_id: true },
          })
        : [],
    ]);

    const vendorMap = new Map(vendors.map((v) => [String(v.id), v]));
    const zoneMap = new Map(zones.map((z) => [String(z.id), z.name]));
    const modMap = new Map(modules.map((m) => [String(m.id), m.module_name]));
    const itemCountMap = new Map(itemCounts.map((ic) => [String(ic.store_id), ic._count.store_id]));

    const computeStoreAvgRating = (ratingJson?: string | null): number => {
      if (!ratingJson) return 0;
      try {
        const parsed = JSON.parse(ratingJson);
        if (Array.isArray(parsed) && parsed.length === 5) {
          const totalRatings = parsed.reduce((s: number, v: any) => s + Number(v || 0), 0);
          if (!totalRatings) return 0;
          const weighted = parsed.reduce((s: number, v: any, idx: number) => s + Number(v || 0) * (5 - idx), 0);
          return Number((weighted / totalRatings).toFixed(1));
        }
      } catch {}
      return 0;
    };

    const data = rows.map((s) => {
      const v = vendorMap.get(String(s.vendor_id));
      return {
        ...s,
        owner_name: v ? `${v.f_name || ''} ${v.l_name || ''}`.trim() : 'Owner',
        owner_phone: v?.phone || s.phone,
        vendor_status: v ? v.status : null,
        zone_name: s.zone_id ? zoneMap.get(String(s.zone_id)) || 'Zone deleted' : 'Zone deleted',
        module_name: modMap.get(String(s.module_id)) || 'Food',
        total_products: itemCountMap.get(String(s.id)) ?? 0,
        avg_rating: computeStoreAvgRating(s.rating),
      };
    });

    return {
      total,
      page: Number(page) || 1,
      limit: take,
      languages,
      stats: {
        total_stores: allStores,
        active_stores: activeStores,
        inactive_stores: inactiveStores,
        newly_joined: newlyJoined,
        total_transactions: txCount,
        commission_earned: Math.round(Number(txAgg._sum.admin_commission ?? 0)),
        total_withdraws: Math.round(Number(withdrawAgg._sum.amount ?? 0)),
      },
      data,
    };
  }

  @Get('store/view/:id')
  async viewStore(@Param('id') id: string) {
    const storeId = BigInt(id);
    const store = await this.prisma.stores.findUnique({ where: { id: storeId } });
    if (!store) return { error: 'Store not found', data: null };

    const [
      vendor,
      zone,
      mod,
      wallet,
      sub,
      ordersRaw,
      itemsRaw,
      discounts,
      withdraws,
      disbursements,
      cashTxns,
      orderTxns,
      subTxns,
      categories,
    ] = await Promise.all([
      this.prisma.vendors.findUnique({ where: { id: store.vendor_id } }),
      store.zone_id ? this.prisma.zones.findUnique({ where: { id: store.zone_id } }) : null,
      this.prisma.modules.findUnique({ where: { id: store.module_id } }),
      this.prisma.store_wallets.findFirst({ where: { vendor_id: store.vendor_id } }),
      this.prisma.store_subscriptions.findFirst({ where: { store_id: storeId }, orderBy: { id: 'desc' } }),
      this.prisma.orders.findMany({ where: { store_id: storeId }, orderBy: { id: 'desc' }, take: 200 }),
      this.prisma.items.findMany({ where: { store_id: storeId }, orderBy: { id: 'desc' }, take: 200 }),
      this.prisma.discounts.findMany({ where: { store_id: storeId }, orderBy: { id: 'desc' }, take: 50 }),
      this.prisma.withdraw_requests.findMany({ where: { vendor_id: store.vendor_id }, orderBy: { id: 'desc' }, take: 100 }),
      this.prisma.disbursement_details.findMany({ where: { store_id: storeId }, orderBy: { id: 'desc' }, take: 100 }),
      this.prisma.account_transactions.findMany({ where: { from_type: 'store', from_id: store.vendor_id }, orderBy: { id: 'desc' }, take: 100 }),
      this.prisma.order_transactions.findMany({ where: { vendor_id: store.vendor_id }, orderBy: { id: 'desc' }, take: 100 }),
      this.prisma.subscription_transactions.findMany({ where: { store_id: storeId }, orderBy: { id: 'desc' }, take: 50 }),
      this.prisma.categories.findMany({ select: { id: true, name: true } }),
    ]);

    const pkgId = sub?.package_id ?? store.package_id;
    const pkg = pkgId ? await this.prisma.subscription_packages.findUnique({ where: { id: pkgId } }) : null;
    let zonePolygon: Array<{ lat: number; lng: number }> = [];
    if (store.zone_id) {
      const zRaw: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT coordinates::text AS coords FROM zones WHERE id = $1 LIMIT 1`,
        store.zone_id,
      );
      if (zRaw[0]?.coords) zonePolygon = this.parsePolygonText(String(zRaw[0].coords));
    }

    // Enrich orders with customer name/phone
    const orderUserIds = [...new Set(ordersRaw.map((o) => o.user_id).filter(Boolean))] as bigint[];
    const orderUsers = orderUserIds.length
      ? await this.prisma.users.findMany({
          where: { id: { in: orderUserIds } },
          select: { id: true, f_name: true, l_name: true, phone: true },
        })
      : [];
    const userMap = new Map(orderUsers.map((u) => [String(u.id), u]));

    const orders = ordersRaw.map((o) => {
      const u = o.user_id ? userMap.get(String(o.user_id)) : null;
      return {
        ...o,
        customer_valid: !!u,
        customer_name: u ? `${u.f_name || ''} ${u.l_name || ''}`.trim() : null,
        customer_phone: u?.phone || null,
      };
    });

    // Enrich items with category name
    const catMap = new Map(categories.map((c) => [String(c.id), c.name]));
    const items = itemsRaw.map((it) => ({
      ...it,
      category_name: it.category_id ? catMap.get(String(it.category_id)) || '-' : '-',
    }));

    const itemIds = itemsRaw.map((it) => it.id);
    const reviewsRaw = itemIds.length
      ? await this.prisma.reviews.findMany({ where: { item_id: { in: itemIds } }, orderBy: { id: 'desc' }, take: 100 })
      : [];
    const itemNameMap = new Map(itemsRaw.map((it) => [String(it.id), { name: it.name, image: it.image }]));
    const reviews = reviewsRaw.map((rv) => ({
      ...rv,
      item_name: itemNameMap.get(String(rv.item_id))?.name || `Item #${rv.item_id}`,
      item_image: itemNameMap.get(String(rv.item_id))?.image || '',
    }));

    const totalEarning = Number(wallet?.total_earning ?? 0);
    const totalWithdrawn = Number(wallet?.total_withdrawn ?? 0);
    const pendingWithdraw = Number(wallet?.pending_withdraw ?? 0);
    const collectedCash = Number(wallet?.collected_cash ?? 0);
    const withdrawable = Math.max(0, totalEarning - totalWithdrawn - pendingWithdraw - collectedCash);

    const isExpired = sub?.expiry_date ? new Date(sub.expiry_date) < new Date() : false;
    const businessPlanLabel =
      store.store_business_model === 'unsubscribed'
        ? 'Unsubscribed'
        : store.store_business_model === 'subscription'
          ? 'Subscription'
          : 'Commission Base';

    const totalBill = subTxns.reduce((sum, t) => sum + Number(t.paid_amount || 0), 0);

    return {
      data: {
        ...store,
        zone_name: zone?.name || '-',
        zone_polygon: zonePolygon,
        module_name: mod?.module_name || 'Food',
        owner: vendor
          ? {
              id: Number(vendor.id),
              f_name: vendor.f_name,
              l_name: vendor.l_name,
              email: vendor.email,
              phone: vendor.phone,
              image: vendor.image,
            }
          : null,
        wallet: {
          collected_cash: Math.round(collectedCash),
          pending_withdraw: Math.round(pendingWithdraw),
          total_withdrawn: Math.round(totalWithdrawn),
          withdrawable_balance: Math.round(withdrawable),
          total_earning: Math.round(totalEarning),
        },
        business_plan: {
          model: store.store_business_model,
          label: businessPlanLabel,
          is_expired: isExpired || store.store_business_model === 'unsubscribed',
          package_name: pkg?.package_name || '-',
          price: Number(pkg?.price ?? 0),
          validity: sub?.validity ?? pkg?.validity ?? 0,
          expiry_date: sub?.expiry_date || null,
          total_bill: Math.round(totalBill),
          uses_count: sub?.total_package_renewed ?? subTxns.length ?? 0,
          max_order: sub?.max_order || pkg?.max_order || 'unlimited',
          max_product: sub?.max_product || pkg?.max_product || 'unlimited',
          pos: sub?.pos ?? pkg?.pos ?? 1,
          mobile_app: sub?.mobile_app ?? pkg?.mobile_app ?? 1,
          chat: sub?.chat ?? pkg?.chat ?? 1,
          review: sub?.review ?? pkg?.review ?? 1,
          self_delivery: sub?.self_delivery ?? pkg?.self_delivery ?? 1,
        },
        documents: [
          { key: 'gst', label: 'GST', number: store.gst_number || '', image: store.gst_image || '' },
          { key: 'aadhaar', label: 'Aadhaar', number: store.aadhaar_number || '', image: store.aadhaar_image || '' },
          { key: 'msme', label: 'MSME', number: store.msme_number || '', image: store.msme_image || '' },
          { key: 'pan', label: 'PAN', number: store.pan_number || '', image: store.pan_image || '' },
          { key: 'fssai', label: 'FSSAI', number: store.fssai_number || '', image: store.fssai_image || '' },
        ],
        orders,
        items,
        reviews,
        discounts,
        cash_transactions: cashTxns,
        order_transactions: orderTxns,
        transactions: withdraws,
        disbursements,
        ...(await (async () => {
          const [trans, langs] = await Promise.all([
            this.prisma.translations.findMany({
              where: { translationable_type: 'App\\Models\\Store', translationable_id: store.id },
            }),
            this.getBannerLanguages(),
          ]);
          const name_translations: Record<string, string> = {};
          const address_translations: Record<string, string> = {};
          for (const t of trans) {
            if (!t.locale) continue;
            if (t.key === 'name') name_translations[t.locale] = t.value || '';
            if (t.key === 'address') address_translations[t.locale] = t.value || '';
          }
          return { name_translations, address_translations, languages: langs };
        })()),
      },
    };
  }

  @Post('store/discount/:id')
  async addStoreDiscount(@Param('id') id: string, @Body() b: any) {
    const created = await this.prisma.discounts.create({
      data: {
        store_id: BigInt(id),
        start_date: b.start_date ? new Date(b.start_date) : new Date(),
        end_date: b.end_date ? new Date(b.end_date) : new Date(Date.now() + 30 * 86400000),
        start_time: b.start_time ? new Date(`1970-01-01T${b.start_time}:00Z`) : null,
        end_time: b.end_time ? new Date(`1970-01-01T${b.end_time}:00Z`) : null,
        min_purchase: Number(b.min_purchase || 0),
        max_discount: Number(b.max_discount || 0),
        discount: Number(b.discount || 0),
        discount_type: 'percent',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Discount created', data: created };
  }

  @Put('store/settings/:id')
  async updateStoreSettings(@Param('id') id: string, @Body() b: any) {
    const data: any = { updated_at: new Date() };
    const intFields = ['item_section', 'schedule_order', 'delivery', 'take_away', 'free_delivery', 'self_delivery_system', 'pos_system', 'announcement', 'status', 'active', 'cutlery', 'prescription_order'];
    for (const f of intFields) {
      if (b[f] !== undefined) data[f] = Number(b[f]);
    }
    if (b.minimum_order !== undefined) data.minimum_order = Number(b.minimum_order);
    if (b.tax !== undefined) data.tax = Number(b.tax);
    if (b.delivery_time !== undefined) data.delivery_time = String(b.delivery_time);
    if (b.announcement_message !== undefined) data.announcement_message = String(b.announcement_message);
    if (b.meta_title !== undefined) data.meta_title = String(b.meta_title);
    if (b.meta_description !== undefined) data.meta_description = String(b.meta_description);

    const updated = await this.prisma.stores.update({
      where: { id: BigInt(id) },
      data,
    });
    return { message: 'Store settings updated', data: updated };
  }

  @Put('store/update/:id')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'logo', maxCount: 1 },
      { name: 'cover_photo', maxCount: 1 },
    ]),
  )
  async updateStore(
    @Param('id') id: string,
    @Body() b: any,
    @UploadedFiles() files?: { logo?: Express.Multer.File[]; cover_photo?: Express.Multer.File[] },
  ) {
    const storeId = BigInt(id);
    const existing = await this.prisma.stores.findUnique({ where: { id: storeId } });
    if (!existing) throw new NotFoundException('Store not found');

    const now = new Date();
    let logoName = existing.logo;
    let coverName = existing.cover_photo;
    const logoFile = files?.logo?.[0];
    const coverFile = files?.cover_photo?.[0];
    if (logoFile) {
      const ext = extname(logoFile.originalname) || '.png';
      logoName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'store');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, logoName), logoFile.buffer);
    }
    if (coverFile) {
      const ext = extname(coverFile.originalname) || '.png';
      coverName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'store', 'cover');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, coverName), coverFile.buffer);
    }

    const updatedStore = await this.prisma.stores.update({
      where: { id: storeId },
      data: {
        name: b.name !== undefined ? String(b.name).trim() : existing.name,
        address: b.address !== undefined ? String(b.address) : existing.address,
        tax: b.tax !== undefined ? Number(b.tax) : existing.tax,
        delivery_time: b.delivery_time !== undefined ? String(b.delivery_time) : existing.delivery_time,
        zone_id: b.zone_id ? BigInt(b.zone_id) : existing.zone_id,
        latitude: b.latitude !== undefined ? String(b.latitude) : existing.latitude,
        longitude: b.longitude !== undefined ? String(b.longitude) : existing.longitude,
        phone: b.phone !== undefined && String(b.phone).trim() ? String(b.phone).trim() : existing.phone,
        email: b.email !== undefined && String(b.email).trim() ? String(b.email).trim() : existing.email,
        logo: logoName,
        cover_photo: coverName,
        updated_at: now,
      },
    });

    if (existing.vendor_id) {
      const vendorData: any = { updated_at: now };
      if (b.f_name !== undefined) vendorData.f_name = String(b.f_name).trim();
      if (b.l_name !== undefined) vendorData.l_name = String(b.l_name).trim();
      if (b.phone !== undefined && String(b.phone).trim()) vendorData.phone = String(b.phone).trim();
      if (b.email !== undefined && String(b.email).trim()) vendorData.email = String(b.email).trim();
      if (b.password && String(b.password).length >= 6) {
        vendorData.password = await bcrypt.hash(String(b.password), 10);
      }
      await this.prisma.vendors.update({
        where: { id: existing.vendor_id },
        data: vendorData,
      });
    }

    const syncTrans = async (key: 'name' | 'address', raw: any) => {
      if (raw === undefined) return;
      const map = this.parseTranslationsPayload(raw);
      for (const [locale, val] of Object.entries(map)) {
        if (locale === 'default') continue;
        const text = String(val ?? '').trim();
        const found = await this.prisma.translations.findFirst({
          where: { translationable_type: 'App\\Models\\Store', translationable_id: storeId, locale, key },
        });
        if (found) {
          if (text) await this.prisma.translations.update({ where: { id: found.id }, data: { value: text, updated_at: now } });
          else await this.prisma.translations.delete({ where: { id: found.id } });
        } else if (text) {
          await this.prisma.translations.create({
            data: { translationable_type: 'App\\Models\\Store', translationable_id: storeId, locale, key, value: text, created_at: now, updated_at: now },
          });
        }
      }
    };
    await Promise.all([
      syncTrans('name', b.name_translations),
      syncTrans('address', b.address_translations),
    ]);

    return { message: 'Store updated successfully', data: updatedStore };
  }

  @Post('store/store')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'logo', maxCount: 1 },
      { name: 'cover_photo', maxCount: 1 },
    ]),
  )
  async createStore(
    @Body() body: any,
    @UploadedFiles() files?: { logo?: Express.Multer.File[]; cover_photo?: Express.Multer.File[] },
  ) {
    const name = String(body.name ?? '').trim();
    if (!name) throw new BadRequestException('Store name is required');

    const now = new Date();
    const phone = String(body.phone || '').trim() || `${Date.now()}`.slice(-10);
    const email = String(body.email || '').trim().toLowerCase() || `store_${Date.now()}@smartvyapaar.com`;

    const [dupVendorPhone, dupStorePhone, dupVendorEmail] = await Promise.all([
      this.prisma.vendors.findFirst({ where: { phone } }),
      this.prisma.stores.findFirst({ where: { phone } }),
      this.prisma.vendors.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } }),
    ]);

    if (dupVendorPhone || dupStorePhone) {
      throw new ConflictException(`Phone number "${phone}" is already registered with another store.`);
    }
    if (dupVendorEmail) {
      throw new ConflictException(`Email "${email}" is already registered with another store.`);
    }

    let logoName: string | null = null;
    let coverName: string | null = null;
    const logoFile = files?.logo?.[0];
    const coverFile = files?.cover_photo?.[0];
    if (logoFile) {
      const ext = extname(logoFile.originalname) || '.png';
      logoName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'store');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, logoName), logoFile.buffer);
    }
    if (coverFile) {
      const ext = extname(coverFile.originalname) || '.png';
      coverName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'store', 'cover');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, coverName), coverFile.buffer);
    }

    const hashedPassword = await bcrypt.hash(String(body.password || '12345678'), 10);

    const vendor = await this.prisma.vendors.create({
      data: {
        f_name: String(body.f_name || name || 'Owner').trim(),
        l_name: String(body.l_name || '').trim(),
        phone,
        email,
        password: hashedPassword,
        status: 1,
        created_at: now,
        updated_at: now,
      },
    });
    const store = await this.prisma.stores.create({
      data: {
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        phone,
        email,
        address: body.address || '',
        logo: logoName,
        cover_photo: coverName,
        latitude: String(body.latitude || '25.3176'),
        longitude: String(body.longitude || '82.9739'),
        tax: Number(body.tax || 0),
        delivery_time: body.delivery_time || '30-40 min',
        zone_id: body.zone_id ? BigInt(body.zone_id) : BigInt(4),
        module_id: BigInt(body.module_id || 2),
        vendor_id: vendor.id,
        status: 1,
        active: 1,
        created_at: now,
        updated_at: now,
      },
    });

    const nameTrans = this.parseTranslationsPayload(body.name_translations);
    const addrTrans = this.parseTranslationsPayload(body.address_translations);
    for (const [locale, val] of Object.entries(nameTrans)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: { translationable_type: 'App\\Models\\Store', translationable_id: store.id, locale, key: 'name', value: text, created_at: now, updated_at: now },
        });
      }
    }
    for (const [locale, val] of Object.entries(addrTrans)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: { translationable_type: 'App\\Models\\Store', translationable_id: store.id, locale, key: 'address', value: text, created_at: now, updated_at: now },
        });
      }
    }

    return { message: 'Store added successfully', store };
  }

  @Patch('store/application/:id')
  async updateStoreApplication(@Param('id') id: string, @Body() body: { status: number }) {
    const store = await this.prisma.stores.findUnique({ where: { id: BigInt(id) } });
    if (!store) throw new NotFoundException('Store not found');
    const approved = Number(body.status) === 1;
    const now = new Date();
    await this.prisma.stores.update({
      where: { id: store.id },
      data: { status: approved ? 1 : 0, active: approved ? 1 : 0, updated_at: now },
    });
    if (store.vendor_id) {
      await this.prisma.vendors.update({
        where: { id: store.vendor_id },
        data: { status: approved ? 1 : 0, updated_at: now },
      });
    }
    return { message: approved ? 'Store application approved' : 'Store application denied' };
  }

  @Post('store/bulk-import')
  async bulkImportStores(@Body() body: { mode?: 'new' | 'update'; module_id?: number; rows: any[] }) {
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    if (!rows.length) throw new BadRequestException('No rows found to import');
    const now = new Date();
    const defaultMod = BigInt(body.module_id || 2);
    const defaultPass = await bcrypt.hash('12345678', 10);
    let count = 0;

    for (const r of rows) {
      const name = String(r.name || r.Name || '').trim();
      if (!name) continue;
      if (body.mode === 'update' && r.id && /^\d+$/.test(String(r.id))) {
        await this.prisma.stores.updateMany({
          where: { id: BigInt(r.id) },
          data: {
            name,
            address: String(r.address || ''),
            delivery_time: String(r.delivery_time || '30-40 min'),
            status: Number(r.status ?? 1),
            updated_at: now,
          },
        });
        count++;
      } else {
        const phone = String(r.phone || '').trim() || `${Date.now()}${count}`.slice(-10);
        const email = String(r.email || '').trim().toLowerCase() || `store_${Date.now()}_${count}@smartvyapaar.com`;
        const dup = await this.prisma.vendors.findFirst({ where: { OR: [{ phone }, { email }] } });
        if (dup) continue;
        const vendor = await this.prisma.vendors.create({
          data: {
            f_name: String(r.f_name || name).trim(),
            l_name: String(r.l_name || '').trim(),
            phone,
            email,
            password: defaultPass,
            status: 1,
            created_at: now,
            updated_at: now,
          },
        });
        await this.prisma.stores.create({
          data: {
            name,
            slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            phone,
            email,
            address: String(r.address || ''),
            latitude: String(r.latitude || '25.3176'),
            longitude: String(r.longitude || '82.9739'),
            delivery_time: String(r.delivery_time || '30-40 min'),
            zone_id: r.zone_id && /^\d+$/.test(String(r.zone_id)) ? BigInt(r.zone_id) : BigInt(4),
            module_id: r.module_id && /^\d+$/.test(String(r.module_id)) ? BigInt(r.module_id) : defaultMod,
            vendor_id: vendor.id,
            status: Number(r.status ?? 1),
            active: 1,
            created_at: now,
            updated_at: now,
          },
        });
        count++;
      }
    }
    return { message: `${count} stores ${body.mode === 'update' ? 'updated' : 'imported'} successfully`, count };
  }

  @Patch('store/featured/:id')
  async toggleStoreFeatured(@Param('id') id: string, @Body() body: { featured: number }) {
    const store = await this.prisma.stores.update({
      where: { id: BigInt(id) },
      data: { featured: Number(body.featured), updated_at: new Date() },
    });
    return { message: 'Store featured updated', store };
  }

  // ==================== RECOMMENDED STORES (100% Laravel store_configs Parity) ====================
  private calcStoreRatingObj(ratingJson?: string | null): { rating: number; total: number } {
    if (!ratingJson) return { rating: 0, total: 0 };
    try {
      const parsed = JSON.parse(ratingJson);
      if (Array.isArray(parsed) && parsed.length === 5) {
        const total = parsed.reduce((s: number, v: any) => s + Number(v || 0), 0);
        if (!total) return { rating: 0, total: 0 };
        const weighted = parsed.reduce((s: number, v: any, idx: number) => s + Number(v || 0) * (5 - idx), 0);
        return { rating: Number((weighted / total).toFixed(1)), total };
      }
    } catch {}
    return { rating: 0, total: 0 };
  }

  @Get('store/recommended-list')
  async listRecommendedStores(
    @Query('module_id') moduleId?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 25));

    const [configs, shuffleSetting] = await Promise.all([
      this.prisma.store_configs.findMany({
        where: { is_recommended_deleted: 0 },
        select: { store_id: true, is_recommended: true },
      }),
      this.prisma.business_settings.findFirst({ where: { key: 'shuffle_recommended_store' } }),
    ]);

    const configMap = new Map(configs.map((c) => [String(c.store_id), c.is_recommended]));
    const recStoreIds = configs.map((c) => c.store_id);

    if (!recStoreIds.length) {
      return {
        total: 0,
        page: p,
        limit: l,
        shuffle_recommended_store: shuffleSetting?.value === '1' ? 1 : 0,
        data: [],
      };
    }

    const where: any = { id: { in: recStoreIds } };
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) where.module_id = BigInt(moduleId);
    if (search?.trim()) where.name = { contains: search.trim(), mode: 'insensitive' };

    const [total, rows] = await Promise.all([
      this.prisma.stores.count({ where }),
      this.prisma.stores.findMany({ where, orderBy: { id: 'desc' }, skip: (p - 1) * l, take: l }),
    ]);

    const sIds = rows.map((s) => s.id);
    const [itemCounts, orderCounts] = await Promise.all([
      sIds.length
        ? this.prisma.items.groupBy({ by: ['store_id'], where: { store_id: { in: sIds } }, _count: { store_id: true } })
        : [],
      sIds.length
        ? this.prisma.orders.groupBy({ by: ['store_id'], where: { store_id: { in: sIds } }, _count: { store_id: true } })
        : [],
    ]);
    const itemMap = new Map(itemCounts.map((x) => [String(x.store_id), x._count.store_id]));
    const orderMap = new Map(orderCounts.map((x) => [String(x.store_id), x._count.store_id]));

    const data = rows.map((s) => {
      const rObj = this.calcStoreRatingObj(s.rating);
      return {
        ...s,
        avg_rating: rObj.rating,
        rating_total: rObj.total,
        items_count: itemMap.get(String(s.id)) ?? 0,
        orders_count: orderMap.get(String(s.id)) ?? s.order_count ?? 0,
        is_recommended: configMap.get(String(s.id)) ?? 0,
      };
    });

    return {
      total,
      page: p,
      limit: l,
      shuffle_recommended_store: shuffleSetting?.value === '1' ? 1 : 0,
      data,
    };
  }

  @Get('store/recommended-search')
  async searchStoresForRecommended(
    @Query('name') name = '',
    @Query('module_id') moduleId?: string,
  ) {
    const where: any = { status: 1 };
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) where.module_id = BigInt(moduleId);
    if (name.trim()) where.name = { contains: name.trim(), mode: 'insensitive' };

    const rows = await this.prisma.stores.findMany({
      where,
      select: { id: true, name: true, logo: true, address: true, rating: true, order_count: true },
      orderBy: { name: 'asc' },
      take: 25,
    });
    const sIds = rows.map((s) => s.id);
    const [itemCounts, orderCounts] = await Promise.all([
      sIds.length
        ? this.prisma.items.groupBy({ by: ['store_id'], where: { store_id: { in: sIds } }, _count: { store_id: true } })
        : [],
      sIds.length
        ? this.prisma.orders.groupBy({ by: ['store_id'], where: { store_id: { in: sIds } }, _count: { store_id: true } })
        : [],
    ]);
    const itemMap = new Map(itemCounts.map((x) => [String(x.store_id), x._count.store_id]));
    const orderMap = new Map(orderCounts.map((x) => [String(x.store_id), x._count.store_id]));

    return {
      data: rows.map((s) => {
        const rObj = this.calcStoreRatingObj(s.rating);
        return {
          ...s,
          avg_rating: rObj.rating,
          rating_total: rObj.total,
          items_count: itemMap.get(String(s.id)) ?? 0,
          orders_count: orderMap.get(String(s.id)) ?? s.order_count ?? 0,
        };
      }),
    };
  }

  @Post('store/recommended-add')
  async addRecommendedStores(@Body() body: { store_ids: Array<number | string> }) {
    const ids = Array.isArray(body?.store_ids) ? body.store_ids.filter((x) => /^\d+$/.test(String(x))) : [];
    if (!ids.length) throw new BadRequestException('Please select at least one store');
    const now = new Date();
    for (const rawId of ids) {
      const storeId = BigInt(rawId);
      const existing = await this.prisma.store_configs.findFirst({ where: { store_id: storeId } });
      if (existing) {
        await this.prisma.store_configs.update({
          where: { id: existing.id },
          data: { is_recommended: 1, is_recommended_deleted: 0, updated_at: now },
        });
      } else {
        await this.prisma.store_configs.create({
          data: {
            store_id: storeId,
            is_recommended: 1,
            is_recommended_deleted: 0,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }
    return { message: 'Recommended store added successfully' };
  }

  @Patch('store/recommended-status/:id')
  async toggleRecommendedStoreStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const storeId = BigInt(id);
    const now = new Date();
    const existing = await this.prisma.store_configs.findFirst({ where: { store_id: storeId } });
    if (existing) {
      await this.prisma.store_configs.update({
        where: { id: existing.id },
        data: { is_recommended: Number(body.status), updated_at: now },
      });
    } else {
      await this.prisma.store_configs.create({
        data: {
          store_id: storeId,
          is_recommended: Number(body.status),
          is_recommended_deleted: 0,
          created_at: now,
          updated_at: now,
        },
      });
    }
    return { message: 'Recommended store status updated' };
  }

  @Delete('store/recommended-remove/:id')
  async removeRecommendedStore(@Param('id') id: string) {
    const storeId = BigInt(id);
    await this.prisma.store_configs.updateMany({
      where: { store_id: storeId },
      data: { is_recommended: 0, is_recommended_deleted: 1, updated_at: new Date() },
    });
    return { message: 'Store removed from recommended list' };
  }

  @Patch('store/recommended-shuffle')
  async toggleRecommendedShuffle(@Body() body: { status: number }) {
    const val = Number(body.status) ? '1' : '0';
    const now = new Date();
    const existing = await this.prisma.business_settings.findFirst({ where: { key: 'shuffle_recommended_store' } });
    if (existing) {
      await this.prisma.business_settings.update({ where: { id: existing.id }, data: { value: val, updated_at: now } });
    } else {
      await this.prisma.business_settings.create({
        data: { key: 'shuffle_recommended_store', value: val, created_at: now, updated_at: now },
      });
    }
    return { message: 'Shuffle setting updated', shuffle_recommended_store: Number(val) };
  }

  @Patch('store/status/:id')
  async toggleStoreStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const store = await this.prisma.stores.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Store status updated', store };
  }

  @Delete('store/delete/:id')
  async deleteStore(@Param('id') id: string) {
    await this.prisma.stores.delete({ where: { id: BigInt(id) } });
    return { message: 'Store deleted successfully' };
  }

  // ==================== CUSTOMERS ====================
  @Get('customer/list')
  async listCustomers(
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
    const where: any = search
      ? {
          OR: [
            { f_name: { contains: search, mode: 'insensitive' } },
            { l_name: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [total, data] = await Promise.all([
      this.prisma.users.count({ where }),
      this.prisma.users.findMany({
        where,
        take,
        skip,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          f_name: true,
          l_name: true,
          phone: true,
          email: true,
          status: true,
          order_count: true,
          wallet_balance: true,
          loyalty_point: true,
          created_at: true,
        },
      }),
    ]);
    return { total, page: Number(page) || 1, limit: take, data };
  }

  @Patch('customer/status/:id')
  async toggleCustomerStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const user = await this.prisma.users.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Customer status updated', user };
  }

  // ==================== COUPONS (100% Laravel CouponController Parity) ====================
  @Get('coupon/list')
  async listCoupons(
    @Query('search') search?: string,
    @Query('module_id') moduleId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(1000, Math.max(1, Number(limit) || 25));
    const where: any = { created_by: 'admin' };
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) {
      where.module_id = BigInt(moduleId);
    }
    if (search?.trim()) {
      const terms = search.trim().split(/\s+/).filter(Boolean);
      where.OR = terms.flatMap((t) => [
        { title: { contains: t, mode: 'insensitive' } },
        { code: { contains: t, mode: 'insensitive' } },
      ]);
    }

    const [total, rows, languages] = await Promise.all([
      this.prisma.coupons.count({ where }),
      this.prisma.coupons.findMany({
        where,
        include: { modules: { select: { id: true, module_name: true } } },
        orderBy: { id: 'desc' },
        skip: (p - 1) * l,
        take: l,
      }),
      this.getBannerLanguages(),
    ]);

    const data = rows.map((c) => ({
      ...c,
      min_purchase: Number(c.min_purchase || 0),
      max_discount: Number(c.max_discount || 0),
      discount: Number(c.discount || 0),
      total_uses: Number(c.total_uses || 0),
      module_name: c.modules?.module_name || '',
    }));

    return { total, page: p, limit: l, languages, data };
  }

  @Get('coupon/edit/:id')
  async getCouponById(@Param('id') id: string) {
    const coupon = await this.prisma.coupons.findUnique({
      where: { id: BigInt(id) },
      include: { modules: { select: { id: true, module_name: true } } },
    });
    if (!coupon) throw new NotFoundException('Coupon not found');

    const [translations, languages] = await Promise.all([
      this.prisma.translations.findMany({
        where: {
          translationable_type: 'App\\Models\\Coupon',
          translationable_id: coupon.id,
          key: 'title',
        },
      }),
      this.getBannerLanguages(),
    ]);

    const transMap: Record<string, string> = {};
    for (const t of translations) {
      if (t.locale) transMap[t.locale] = t.value || '';
    }

    let dataArr: string[] = [];
    try {
      const parsed = JSON.parse(coupon.data || '""');
      if (Array.isArray(parsed)) dataArr = parsed.map((x) => String(x));
    } catch {}

    let customerIds: string[] = ['all'];
    try {
      const parsed = JSON.parse(coupon.customer_id || '["all"]');
      if (Array.isArray(parsed) && parsed.length) customerIds = parsed.map((x) => String(x));
    } catch {}

    let linkedStore: any = null;
    const storeIdStr = coupon.store_id ? String(coupon.store_id) : coupon.coupon_type === 'store_wise' ? dataArr[0] : '';
    if (storeIdStr && /^\d+$/.test(storeIdStr)) {
      const st = await this.prisma.stores.findUnique({
        where: { id: BigInt(storeIdStr) },
        select: { id: true, name: true, zone_id: true },
      });
      if (st) {
        const z = st.zone_id
          ? await this.prisma.zones.findUnique({ where: { id: st.zone_id }, select: { name: true } })
          : null;
        linkedStore = {
          ...st,
          zone_name: z?.name || '',
          text: z?.name ? `${st.name} (${z.name})` : st.name,
        };
      }
    }

    return {
      data: {
        ...coupon,
        min_purchase: Number(coupon.min_purchase || 0),
        max_discount: Number(coupon.max_discount || 0),
        discount: Number(coupon.discount || 0),
        total_uses: Number(coupon.total_uses || 0),
        translations: transMap,
        data_ids: dataArr,
        customer_ids: customerIds,
        linked_store: linkedStore,
      },
      languages,
    };
  }

  private normalizeCouponPayload(body: any, isUpdate = false) {
    const title = String(body.title ?? '').trim();
    if (!title) throw new BadRequestException('Default title is required');
    if (title.length > 191) throw new BadRequestException('Title must not exceed 191 characters');

    const code = String(body.code ?? '').trim();
    if (!code) throw new BadRequestException('Code is required');
    if (code.length > 100) throw new BadRequestException('Code must not exceed 100 characters');

    const validTypes = ['zone_wise', 'store_wise', 'free_delivery', 'first_order', 'default'];
    const couponType = String(body.coupon_type ?? '').trim();
    if (!validTypes.includes(couponType)) {
      throw new BadRequestException('Please select a valid coupon type');
    }

    if (!body.start_date || !body.expire_date) {
      throw new BadRequestException('Start date and expire date are required');
    }

    const zoneIds: string[] = Array.isArray(body.zone_ids)
      ? body.zone_ids.map((x: any) => String(x)).filter(Boolean)
      : [];
    const storeIds: string[] = Array.isArray(body.store_ids)
      ? body.store_ids.map((x: any) => String(x)).filter(Boolean)
      : body.store_id
        ? [String(body.store_id)]
        : [];
    const customerIds: string[] = Array.isArray(body.customer_ids) && body.customer_ids.length
      ? body.customer_ids.map((x: any) => String(x)).filter(Boolean)
      : ['all'];

    if (couponType === 'zone_wise' && !zoneIds.length) {
      throw new BadRequestException('Zone is required when coupon type is zone wise');
    }
    if (couponType === 'store_wise' && !storeIds.length) {
      throw new BadRequestException('Store is required when coupon type is store wise');
    }

    const isFreeDelivery = couponType === 'free_delivery';
    const discountType = isFreeDelivery ? '' : String(body.discount_type || 'amount');
    if (!isFreeDelivery && isUpdate && !discountType) {
      throw new BadRequestException('Discount type is required');
    }
    const discount = isFreeDelivery ? 0 : Number(body.discount ?? 0);
    if (!isFreeDelivery && (isNaN(discount) || discount <= 0)) {
      throw new BadRequestException('Discount is required and must be greater than 0');
    }
    if (!isFreeDelivery && discountType === 'percent' && discount > 100) {
      throw new BadRequestException('Percent discount cannot exceed 100');
    }

    const maxDiscount = isFreeDelivery || discountType === 'amount' ? 0 : Number(body.max_discount ?? 0);
    const minPurchase = Number(body.min_purchase ?? 0);
    const limitVal =
      couponType === 'first_order'
        ? 1
        : body.limit !== undefined && body.limit !== null && body.limit !== ''
          ? Number(body.limit)
          : null;

    let dataVal: any = '';
    if (couponType === 'zone_wise') dataVal = zoneIds;
    else if (couponType === 'store_wise') dataVal = storeIds;

    return {
      title,
      code,
      coupon_type: couponType,
      limit: limitVal,
      start_date: new Date(body.start_date),
      expire_date: new Date(body.expire_date),
      min_purchase: isNaN(minPurchase) ? 0 : minPurchase,
      max_discount: isNaN(maxDiscount) ? 0 : maxDiscount,
      discount: isNaN(discount) ? 0 : discount,
      discount_type: discountType,
      data: JSON.stringify(dataVal),
      customer_id: JSON.stringify(customerIds),
      store_id: couponType === 'store_wise' && storeIds[0] && /^\d+$/.test(storeIds[0]) ? BigInt(storeIds[0]) : null,
      module_id: BigInt(body.module_id || 2),
    };
  }

  @Post('coupon/store')
  async createCoupon(@Body() body: any) {
    const payload = this.normalizeCouponPayload(body, false);
    const dup = await this.prisma.coupons.findFirst({ where: { code: payload.code } });
    if (dup) throw new ConflictException('The code has already been taken.');

    const now = new Date();
    const coupon = await this.prisma.coupons.create({
      data: {
        ...payload,
        status: 1,
        created_by: 'admin',
        total_uses: BigInt(0),
        created_at: now,
        updated_at: now,
      },
    });

    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Coupon',
            translationable_id: coupon.id,
            locale,
            key: 'title',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }

    return { message: 'Coupon added successfully', coupon };
  }

  @Put('coupon/update/:id')
  async updateCoupon(@Param('id') id: string, @Body() body: any) {
    const targetId = BigInt(id);
    const existing = await this.prisma.coupons.findUnique({ where: { id: targetId } });
    if (!existing) throw new NotFoundException('Coupon not found');

    const payload = this.normalizeCouponPayload(body, true);
    const dup = await this.prisma.coupons.findFirst({
      where: { code: payload.code, id: { not: targetId } },
    });
    if (dup) throw new ConflictException('The code has already been taken.');

    const now = new Date();
    const coupon = await this.prisma.coupons.update({
      where: { id: targetId },
      data: {
        ...payload,
        updated_at: now,
      },
    });

    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      if (locale === 'default') continue;
      const text = String(val ?? '').trim();
      const existingTrans = await this.prisma.translations.findFirst({
        where: {
          translationable_type: 'App\\Models\\Coupon',
          translationable_id: coupon.id,
          locale,
          key: 'title',
        },
      });
      if (existingTrans) {
        if (text) {
          await this.prisma.translations.update({
            where: { id: existingTrans.id },
            data: { value: text, updated_at: now },
          });
        } else {
          await this.prisma.translations.delete({ where: { id: existingTrans.id } });
        }
      } else if (text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Coupon',
            translationable_id: coupon.id,
            locale,
            key: 'title',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }

    return { message: 'Coupon updated successfully', coupon };
  }

  @Patch('coupon/status/:id')
  async toggleCouponStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const coupon = await this.prisma.coupons.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Coupon status updated', coupon };
  }

  @Delete('coupon/delete/:id')
  async deleteCoupon(@Param('id') id: string) {
    const targetId = BigInt(id);
    await this.prisma.translations.deleteMany({
      where: { translationable_type: 'App\\Models\\Coupon', translationable_id: targetId },
    });
    await this.prisma.coupons.delete({ where: { id: targetId } });
    return { message: 'Coupon deleted successfully' };
  }

  // ==================== BANNERS (100% Laravel BannerController Parity) ====================
  private async getBannerLanguages(): Promise<string[]> {
    const langRow = await this.prisma.business_settings.findFirst({ where: { key: 'language' } });
    try {
      const parsed = JSON.parse(langRow?.value || '["en"]');
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch {}
    return ['en'];
  }

  private parseTranslationsPayload(raw: any): Record<string, string> {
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

  @Get('banner/list')
  async listBanners(
    @Query('module_id') moduleId?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 25));
    const where: any = { created_by: 'admin' };
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) {
      where.module_id = BigInt(moduleId);
    }
    if (search?.trim()) {
      const terms = search.trim().split(/\s+/).filter(Boolean);
      where.OR = terms.map((t) => ({ title: { contains: t, mode: 'insensitive' } }));
    }

    const [total, rows, languages] = await Promise.all([
      this.prisma.banners.count({ where }),
      this.prisma.banners.findMany({
        where,
        include: { modules: { select: { id: true, module_name: true } } },
        orderBy: { id: 'desc' },
        skip: (p - 1) * l,
        take: l,
      }),
      this.getBannerLanguages(),
    ]);

    const data = rows.map((b) => ({
      ...b,
      module_name: b.modules?.module_name || '',
    }));
    return { total, page: p, limit: l, languages, data };
  }

  @Get('banner/get-stores')
  async getBannerStores(
    @Query('zone_id') zoneId?: string,
    @Query('module_id') moduleId?: string,
    @Query('search') search?: string,
  ) {
    const where: any = {
      modules: { module_type: { not: 'rental' } },
    };
    if (zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId)) {
      where.zone_id = BigInt(zoneId);
    }
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) {
      where.module_id = BigInt(moduleId);
    }
    if (search?.trim()) {
      where.name = { contains: search.trim(), mode: 'insensitive' };
    }
    const stores = await this.prisma.stores.findMany({
      where,
      select: { id: true, name: true, zone_id: true, module_id: true, logo: true, email: true, phone: true },
      orderBy: { id: 'asc' },
      take: 200,
    });
    const zoneIds = [...new Set(stores.map((s) => s.zone_id).filter((id): id is bigint => id !== null))];
    const zones = zoneIds.length
      ? await this.prisma.zones.findMany({
          where: { id: { in: zoneIds } },
          select: { id: true, name: true },
        })
      : [];
    const zoneMap = new Map(zones.map((z) => [String(z.id), z.name]));
    return {
      data: stores.map((s) => {
        const zoneName = zoneMap.get(String(s.zone_id)) || '';
        return {
          ...s,
          zone_name: zoneName,
          text: zoneName ? `${s.name} (${zoneName})` : s.name,
        };
      }),
    };
  }

  @Get('banner/get-items')
  async getBannerItems(
    @Query('zone_id') zoneId?: string,
    @Query('module_id') moduleId?: string,
    @Query('search') search?: string,
  ) {
    const where: any = { status: 1 };
    if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId)) {
      where.module_id = BigInt(moduleId);
    }
    if (zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId)) {
      const zStores = await this.prisma.stores.findMany({
        where: { zone_id: BigInt(zoneId), status: 1 },
        select: { id: true },
      });
      where.store_id = { in: zStores.map((s) => s.id) };
    }
    if (search?.trim()) {
      where.name = { contains: search.trim(), mode: 'insensitive' };
    }
    const items = await this.prisma.items.findMany({
      where,
      select: { id: true, name: true, store_id: true, module_id: true, price: true },
      orderBy: { name: 'asc' },
      take: 300,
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

  @Get('banner/edit/:id')
  async getBannerById(@Param('id') id: string) {
    const banner = await this.prisma.banners.findUnique({
      where: { id: BigInt(id) },
      include: { modules: { select: { id: true, module_name: true } } },
    });
    if (!banner) throw new NotFoundException('Banner not found');

    const [translations, languages, zone] = await Promise.all([
      this.prisma.translations.findMany({
        where: {
          translationable_type: 'App\\Models\\Banner',
          translationable_id: banner.id,
          key: 'title',
        },
      }),
      this.getBannerLanguages(),
      this.prisma.zones.findUnique({ where: { id: banner.zone_id }, select: { id: true, name: true } }),
    ]);

    const transMap: Record<string, string> = {};
    for (const t of translations) {
      if (t.locale) transMap[t.locale] = t.value || '';
    }

    let linkedStore: any = null;
    let linkedItem: any = null;
    if (banner.type === 'store_wise' && banner.data && /^\d+$/.test(banner.data)) {
      const store = await this.prisma.stores.findUnique({
        where: { id: BigInt(banner.data) },
        select: { id: true, name: true, logo: true, email: true, phone: true, vendor_id: true },
      });
      if (store) {
        const vendor = store.vendor_id
          ? await this.prisma.vendors.findUnique({
              where: { id: store.vendor_id },
              select: { f_name: true, l_name: true },
            })
          : null;
        linkedStore = {
          ...store,
          vendor_name: vendor ? `${vendor.f_name || ''} ${vendor.l_name || ''}`.trim() : '',
        };
      }
    } else if (banner.type === 'item_wise' && banner.data && /^\d+$/.test(banner.data)) {
      linkedItem = await this.prisma.items.findUnique({
        where: { id: BigInt(banner.data) },
        select: { id: true, name: true, price: true, store_id: true },
      });
    }

    return {
      data: {
        ...banner,
        module_name: banner.modules?.module_name || '',
        zone_name: zone?.name || '',
        translations: transMap,
        linked_store: linkedStore,
        linked_item: linkedItem,
      },
      languages,
    };
  }

  @Post('banner/store')
  @UseInterceptors(FileInterceptor('image'))
  async createBanner(@Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const title = String(body.title ?? '').trim();
    if (!title) throw new BadRequestException('Default title is required!');
    if (title.length > 191) throw new BadRequestException('Title must not exceed 191 characters');

    const zoneId = String(body.zone_id ?? '').trim();
    if (!zoneId || !/^\d+$/.test(zoneId)) throw new BadRequestException('Please select a zone');

    const bannerType = String(body.banner_type || body.type || '').trim();
    if (!['store_wise', 'item_wise', 'default'].includes(bannerType)) {
      throw new BadRequestException('Please select a valid banner type');
    }

    const storeId = String(body.store_id ?? body.data ?? '').trim();
    const itemId = String(body.item_id ?? body.data ?? '').trim();
    if (bannerType === 'store_wise' && !storeId) {
      throw new BadRequestException('Store is required when banner type is store wise');
    }
    if (bannerType === 'item_wise' && !itemId) {
      throw new BadRequestException('Item is required when banner type is item wise');
    }
    if (!file && !body.image) {
      throw new BadRequestException('Banner image is required');
    }

    const now = new Date();
    let imageName = body.image || 'def.png';
    if (file) {
      const ext = extname(file.originalname) || '.png';
      imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'banner');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
    }

    const dataVal = bannerType === 'store_wise' ? storeId : bannerType === 'item_wise' ? itemId : '';
    const banner = await this.prisma.banners.create({
      data: {
        title,
        type: bannerType,
        image: imageName,
        data: dataVal,
        zone_id: BigInt(zoneId),
        module_id: BigInt(body.module_id || 2),
        status: Number(body.status ?? 1),
        featured: Number(body.featured ?? 0),
        default_link: bannerType === 'default' ? (body.default_link || null) : (body.default_link || null),
        created_by: 'admin',
        created_at: now,
        updated_at: now,
      },
    });

    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      const text = String(val ?? '').trim();
      if (locale !== 'default' && text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Banner',
            translationable_id: banner.id,
            locale,
            key: 'title',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }

    return { message: 'Banner added successfully', banner };
  }

  @Put('banner/update/:id')
  @UseInterceptors(FileInterceptor('image'))
  async updateBanner(@Param('id') id: string, @Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const existingBanner = await this.prisma.banners.findUnique({ where: { id: BigInt(id) } });
    if (!existingBanner) throw new NotFoundException('Banner not found');

    const title = String(body.title ?? '').trim();
    if (!title) throw new BadRequestException('Default title is required!');
    if (title.length > 191) throw new BadRequestException('Title must not exceed 191 characters');

    const zoneId = String(body.zone_id ?? '').trim();
    if (!zoneId || !/^\d+$/.test(zoneId)) throw new BadRequestException('Please select a zone');

    const bannerType = String(body.banner_type || body.type || existingBanner.type).trim();
    const storeId = String(body.store_id ?? body.data ?? '').trim();
    const itemId = String(body.item_id ?? body.data ?? '').trim();
    if (bannerType === 'store_wise' && !storeId) {
      throw new BadRequestException('Store is required when banner type is store wise');
    }
    if (bannerType === 'item_wise' && !itemId) {
      throw new BadRequestException('Item is required when banner type is item wise');
    }

    const now = new Date();
    const data: any = {
      title,
      type: bannerType,
      zone_id: BigInt(zoneId),
      data: bannerType === 'store_wise' ? storeId : bannerType === 'item_wise' ? itemId : '',
      default_link: body.default_link !== undefined ? (body.default_link || null) : existingBanner.default_link,
      updated_at: now,
    };
    if (body.module_id && /^\d+$/.test(String(body.module_id))) {
      data.module_id = BigInt(body.module_id);
    }
    if (file) {
      const ext = extname(file.originalname) || '.png';
      const imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'banner');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, imageName), file.buffer);
      data.image = imageName;
    }

    const banner = await this.prisma.banners.update({ where: { id: BigInt(id) }, data });

    const translations = this.parseTranslationsPayload(body.translations);
    for (const [locale, val] of Object.entries(translations)) {
      if (locale === 'default') continue;
      const text = String(val ?? '').trim();
      const existingTrans = await this.prisma.translations.findFirst({
        where: {
          translationable_type: 'App\\Models\\Banner',
          translationable_id: banner.id,
          locale,
          key: 'title',
        },
      });
      if (existingTrans) {
        if (text) {
          await this.prisma.translations.update({
            where: { id: existingTrans.id },
            data: { value: text, updated_at: now },
          });
        } else {
          await this.prisma.translations.delete({ where: { id: existingTrans.id } });
        }
      } else if (text) {
        await this.prisma.translations.create({
          data: {
            translationable_type: 'App\\Models\\Banner',
            translationable_id: banner.id,
            locale,
            key: 'title',
            value: text,
            created_at: now,
            updated_at: now,
          },
        });
      }
    }

    return { message: 'Banner updated successfully', banner };
  }

  @Patch('banner/featured/:id')
  async toggleBannerFeatured(@Param('id') id: string, @Body() body: { featured: number }) {
    const banner = await this.prisma.banners.update({
      where: { id: BigInt(id) },
      data: { featured: Number(body.featured), updated_at: new Date() },
    });
    return { message: 'Banner featured status updated', banner };
  }

  @Patch('banner/status/:id')
  async toggleBannerStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const banner = await this.prisma.banners.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Banner status updated', banner };
  }

  @Delete('banner/delete/:id')
  async deleteBanner(@Param('id') id: string) {
    const targetId = BigInt(id);
    await this.prisma.translations.deleteMany({
      where: { translationable_type: 'App\\Models\\Banner', translationable_id: targetId },
    });
    await this.prisma.banners.delete({ where: { id: targetId } });
    return { message: 'Banner deleted successfully' };
  }

  // ==================== ZONES & MODULES ====================
  private parsePolygonText(text: string): Array<{ lat: number; lng: number }> {
    const pts: Array<{ lat: number; lng: number }> = [];
    const regex = /\(([-\d.]+),([-\d.]+)\)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text || '')) !== null) {
      const lng = parseFloat(m[1]);
      const lat = parseFloat(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push({ lat, lng });
    }
    return pts;
  }

  @Get('zone/list')
  async listZones() {
    const [zones, coordRows] = await Promise.all([
      this.prisma.zones.findMany({
        select: {
          id: true,
          name: true,
          display_name: true,
          status: true,
          cash_on_delivery: true,
          digital_payment: true,
          offline_payment: true,
        },
        orderBy: { id: 'asc' },
      }),
      this.prisma.$queryRawUnsafe<Array<{ id: bigint; coords: string }>>(
        `SELECT id, coordinates::text AS coords FROM zones`,
      ),
    ]);
    const cMap = new Map(coordRows.map((r) => [String(r.id), this.parsePolygonText(r.coords)]));
    const data = zones.map((z) => {
      const polygon = cMap.get(String(z.id)) || [];
      const center = polygon.length
        ? {
            lat: polygon.reduce((s, p) => s + p.lat, 0) / polygon.length,
            lng: polygon.reduce((s, p) => s + p.lng, 0) / polygon.length,
          }
        : { lat: 25.3176, lng: 82.9739 };
      return { ...z, polygon, center };
    });
    return { total: data.length, data };
  }

  @Patch('zone/status/:id')
  async toggleZoneStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const zone = await this.prisma.zones.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
      select: { id: true, name: true, status: true },
    });
    return { message: 'Zone status updated', zone };
  }

  @Get('module/list')
  async listModules() {
    const data = await this.prisma.modules.findMany({ orderBy: { id: 'asc' } });
    return { total: data.length, data };
  }

  @Post('module/store')
  @UseInterceptors(FileInterceptor('icon'))
  async createModule(@Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    const now = new Date();
    let iconName = body.icon || 'def.png';
    if (file) {
      const ext = extname(file.originalname) || '.png';
      iconName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      const dir = join(process.cwd(), 'uploads', 'module');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, iconName), file.buffer);
    }
    const mod = await this.prisma.modules.create({
      data: {
        module_name: body.module_name,
        module_type: body.module_type || 'ecommerce',
        description: body.description || '',
        icon: iconName,
        thumbnail: iconName,
        status: 1,
        theme_id: 1,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'Business module created successfully', module: mod };
  }

  @Patch('module/status/:id')
  async toggleModuleStatus(@Param('id') id: string, @Body() body: { status: number }) {
    const mod = await this.prisma.modules.update({
      where: { id: BigInt(id) },
      data: { status: Number(body.status), updated_at: new Date() },
    });
    return { message: 'Module status updated', module: mod };
  }
}
