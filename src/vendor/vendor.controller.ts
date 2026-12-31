import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';

@Controller()
export class VendorController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private compareLaravelPassword(plain: string, hash: string): Promise<boolean> {
    const normalized = hash.startsWith('$2y$') ? `$2a$${hash.slice(4)}` : hash;
    return bcrypt.compare(plain, normalized);
  }

  private async getVendorFromHeader(authHeader?: string) {
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Missing vendor token');
    try {
      const payload: any = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });
      if (payload.role !== 'vendor' && payload.role !== 'vendor_employee') {
        throw new UnauthorizedException('Invalid vendor token');
      }
      const vendor = await this.prisma.vendors.findUnique({ where: { id: BigInt(payload.sub) } });
      if (!vendor) throw new UnauthorizedException('Vendor not found');
      const store = payload.store_id
        ? await this.prisma.stores.findUnique({ where: { id: BigInt(payload.store_id) } })
        : await this.prisma.stores.findFirst({ where: { vendor_id: vendor.id } });

      let employee: any = null;
      let permissions: string[] = ['*'];
      let roleName = 'Store Owner';

      if (payload.role === 'vendor_employee' && payload.employee_id) {
        employee = await this.prisma.vendor_employees.findUnique({ where: { id: BigInt(payload.employee_id) } });
        if (!employee) throw new UnauthorizedException('Employee not found');
        const empRole = await this.prisma.employee_roles.findUnique({ where: { id: employee.employee_role_id } });
        roleName = empRole?.name || 'Employee';
        permissions = [];
        if (empRole?.modules) {
          try {
            const parsed = JSON.parse(empRole.modules);
            if (Array.isArray(parsed)) permissions = parsed.map((x) => String(x));
          } catch {
            permissions = [];
          }
        }
      }

      return { vendor, store, employee, is_employee: payload.role === 'vendor_employee', role_name: roleName, permissions };
    } catch {
      throw new UnauthorizedException('Invalid or expired vendor token');
    }
  }

  private async handleLogin(body: { email: string; password: string }) {
    const vendor = await this.prisma.vendors.findFirst({
      where: { email: { equals: (body.email || '').trim(), mode: 'insensitive' } },
    });
    if (!vendor || !(await this.compareLaravelPassword(body.password || '', vendor.password))) {
      throw new UnauthorizedException('Credentials does not match.');
    }
    const store = await this.prisma.stores.findFirst({ where: { vendor_id: vendor.id } });
    const token = await this.jwtService.signAsync(
      { sub: String(vendor.id), email: vendor.email, role: 'vendor', store_id: store ? Number(store.id) : null },
      { secret: this.configService.get<string>('JWT_SECRET'), expiresIn: '7d' },
    );
    return {
      token,
      accessToken: token,
      vendor: {
        id: Number(vendor.id),
        f_name: vendor.f_name,
        l_name: vendor.l_name,
        email: vendor.email,
        phone: vendor.phone,
        store_id: store ? Number(store.id) : null,
        store_name: store?.name || null,
        is_employee: false,
        role_name: 'Store Owner',
        permissions: ['*'],
      },
    };
  }

  @Post('vendor/auth/employee-login')
  async loginVendorEmployee(@Body() body: { email: string; password: string }) {
    const emp = await this.prisma.vendor_employees.findFirst({
      where: { email: { equals: (body.email || '').trim(), mode: 'insensitive' } },
    });
    if (!emp || emp.status !== 1 || !(await this.compareLaravelPassword(body.password || '', emp.password))) {
      throw new UnauthorizedException('Credentials does not match.');
    }
    const [store, empRole] = await Promise.all([
      this.prisma.stores.findUnique({ where: { id: emp.store_id } }),
      this.prisma.employee_roles.findUnique({ where: { id: emp.employee_role_id } }),
    ]);

    let permissions: string[] = [];
    if (empRole?.modules) {
      try {
        const parsed = JSON.parse(empRole.modules);
        if (Array.isArray(parsed)) permissions = parsed.map((x) => String(x));
      } catch {
        permissions = [];
      }
    }

    const token = await this.jwtService.signAsync(
      {
        sub: String(emp.vendor_id),
        employee_id: String(emp.id),
        email: emp.email,
        role: 'vendor_employee',
        store_id: Number(emp.store_id),
        role_id: Number(emp.employee_role_id),
        permissions,
      },
      { secret: this.configService.get<string>('JWT_SECRET'), expiresIn: '7d' },
    );

    return {
      token,
      accessToken: token,
      vendor: {
        id: Number(emp.id),
        employee_id: Number(emp.id),
        vendor_id: Number(emp.vendor_id),
        f_name: emp.f_name,
        l_name: emp.l_name,
        email: emp.email,
        phone: emp.phone,
        store_id: Number(emp.store_id),
        store_name: store?.name || null,
        is_employee: true,
        role_name: empRole?.name || 'Employee',
        permissions,
      },
    };
  }

  @Post('v1/auth/vendor/login')
  async loginV1(@Body() body: { email: string; password: string }) {
    return this.handleLogin(body);
  }

  @Post('vendor/auth/login')
  async loginPanel(@Body() body: { email: string; password: string }) {
    return this.handleLogin(body);
  }

  @Get('vendor/dashboard')
  async dashboard(@Headers('authorization') auth?: string) {
    const { vendor, store, employee, is_employee, role_name, permissions } = await this.getVendorFromHeader(auth);
    const storeId = store?.id;
    const [
      allOrders,
      allItems,
      wallet,
      orderTxns,
      categories,
      units,
      brands,
    ] = await Promise.all([
      storeId ? this.prisma.orders.findMany({ where: { store_id: storeId }, orderBy: { id: 'desc' }, take: 500 }) : Promise.resolve([] as any[]),
      storeId ? this.prisma.items.findMany({ where: { store_id: storeId }, orderBy: { order_count: 'desc' }, take: 200 }) : Promise.resolve([] as any[]),
      this.prisma.store_wallets.findFirst({ where: { vendor_id: vendor.id } }),
      this.prisma.order_transactions.findMany({ where: { vendor_id: vendor.id }, orderBy: { id: 'desc' }, take: 500 }),
      store ? this.prisma.categories.findMany({ where: { module_id: store.module_id }, orderBy: { id: 'desc' } }) : Promise.resolve([] as any[]),
      this.prisma.units.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.brands.findMany({ orderBy: { id: 'asc' } }),
    ]);

    const monthlyEarning = Array(12).fill(0);
    const monthlyCommission = Array(12).fill(0);
    for (const tx of orderTxns) {
      const m = tx.created_at ? new Date(tx.created_at).getMonth() : 0;
      monthlyEarning[m] += Number(tx.store_amount || 0);
      monthlyCommission[m] += Number(tx.admin_commission || 0);
    }

    const totalCommission = orderTxns.reduce((s, t) => s + Number(t.admin_commission || 0), 0);

    const topSelling = (allItems as any[]).slice(0, 6);
    const topRated = (allItems as any[])
      .filter((i) => Number(i.avg_rating || 0) > 0)
      .sort((a, b) => Number(b.avg_rating || 0) - Number(a.avg_rating || 0))
      .slice(0, 6);

    const activeAccount = is_employee && employee ? employee : vendor;
    return {
      vendor: {
        id: Number(activeAccount.id),
        f_name: activeAccount.f_name,
        l_name: activeAccount.l_name,
        email: activeAccount.email,
        phone: activeAccount.phone,
        image: activeAccount.image,
        is_employee,
        role_name,
        permissions,
      },
      store,
      stats: {
        total_items: allItems.length,
        total_orders: allOrders.length,
        confirmed: allOrders.filter((o) => o.order_status === 'confirmed' || o.order_status === 'accepted').length,
        processing: allOrders.filter((o) => o.order_status === 'processing').length,
        handover: allOrders.filter((o) => o.order_status === 'handover').length,
        item_on_the_way: allOrders.filter((o) => o.order_status === 'picked_up' || o.order_status === 'item_on_the_way').length,
        delivered: allOrders.filter((o) => o.order_status === 'delivered').length,
        refunded: allOrders.filter((o) => o.order_status === 'refunded').length,
        scheduled: allOrders.filter((o) => o.scheduled === 1).length,
        pending_orders: allOrders.filter((o) => o.order_status === 'pending').length,
        canceled: allOrders.filter((o) => o.order_status === 'canceled').length,
        total_earning: Math.round(Number(wallet?.total_earning ?? 0)),
        commission_given: Math.round(totalCommission),
        total_withdrawn: Math.round(Number(wallet?.total_withdrawn ?? 0)),
        pending_withdraw: Math.round(Number(wallet?.pending_withdraw ?? 0)),
        collected_cash: Math.round(Number(wallet?.collected_cash ?? 0)),
      },
      yearly: {
        earning: monthlyEarning.map((v) => Math.round(v)),
        commission: monthlyCommission.map((v) => Math.round(v)),
      },
      top_selling: topSelling,
      top_rated: topRated,
      categories,
      units,
      brands,
    };
  }

  @Get('vendor/gallery')
  async productGallery(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    const where: any = {};
    if (store) where.module_id = store.module_id;
    if (search) where.name = { contains: search, mode: 'insensitive' };

    const [items, cats, units] = await Promise.all([
      this.prisma.items.findMany({ where, orderBy: { id: 'desc' }, take: 80 }),
      this.prisma.categories.findMany({ select: { id: true, name: true, parent_id: true } }),
      this.prisma.units.findMany({ select: { id: true, unit: true } }),
    ]);
    const catMap = new Map(cats.map((c) => [String(c.id), c]));
    const unitMap = new Map(units.map((u) => [String(u.id), u.unit]));

    const data = items.map((it) => {
      const cat = it.category_id ? catMap.get(String(it.category_id)) : null;
      const parentCat = cat && cat.parent_id ? catMap.get(String(cat.parent_id)) : null;
      return {
        ...it,
        category_name: parentCat ? parentCat.name : (cat?.name || '-'),
        sub_category_name: parentCat ? (cat?.name || '-') : '-',
        unit_name: it.unit_id ? unitMap.get(String(it.unit_id)) || 'PCS' : 'PCS',
      };
    });
    return { total: data.length, data };
  }

  @Get('vendor/categories')
  async listCategories(@Headers('authorization') auth?: string, @Query('position') position = '0', @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    const where: any = { position: Number(position) || 0 };
    if (store) where.module_id = store.module_id;
    if (search) where.name = { contains: search, mode: 'insensitive' };
    const data = await this.prisma.categories.findMany({ where, orderBy: { id: 'desc' }, take: 200 });
    return { total: data.length, data };
  }

  @Post('vendor/pos/order')
  async placePosOrder(@Headers('authorization') auth: string, @Body() body: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new BadRequestException('Store not found');
    const now = new Date();
    const order = await this.prisma.orders.create({
      data: {
        user_id: body.user_id ? BigInt(body.user_id) : null,
        store_id: store.id,
        module_id: store.module_id,
        zone_id: store.zone_id,
        order_amount: Number(body.total || 0),
        coupon_discount_amount: 0,
        payment_status: 'paid',
        order_status: 'delivered',
        total_tax_amount: Number(body.tax || 0),
        payment_method: body.payment_method || 'cash',
        order_type: 'pos',
        delivery_charge: Number(body.delivery_fee || 0),
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'POS Order placed successfully!', order };
  }

  @Put('vendor/items/:id/status')
  async toggleItemStatus(@Headers('authorization') auth: string, @Param('id') id: string, @Body() body: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    const data: any = { updated_at: new Date() };
    if (body.status !== undefined) data.status = Number(body.status);
    if (body.recommended !== undefined) data.recommended = Number(body.recommended);
    if (body.stock !== undefined) data.stock = Number(body.stock);
    await this.prisma.items.updateMany({ where: { id: BigInt(id), store_id: store.id }, data });
    return { message: 'Item updated' };
  }

  @Get('vendor/orders')
  async listOrders(
    @Headers('authorization') auth?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const where: any = { store_id: store.id };
    if (status === 'scheduled') where.scheduled = 1;
    else if (status === 'item_on_the_way') where.order_status = { in: ['picked_up', 'item_on_the_way'] };
    else if (status && status !== 'all') where.order_status = status;

    const rows = await this.prisma.orders.findMany({ where, take: 200, orderBy: { id: 'desc' } });
    const userIds = [...new Set(rows.map((o) => o.user_id).filter(Boolean))] as bigint[];
    const users = userIds.length
      ? await this.prisma.users.findMany({ where: { id: { in: userIds } }, select: { id: true, f_name: true, l_name: true, phone: true } })
      : [];
    const uMap = new Map(users.map((u) => [String(u.id), u]));

    let data = rows.map((o) => {
      const u = o.user_id ? uMap.get(String(o.user_id)) : null;
      return {
        ...o,
        customer_valid: !!u,
        customer_name: u ? `${u.f_name || ''} ${u.l_name || ''}`.trim() : null,
        customer_phone: u?.phone || null,
      };
    });
    if (search) data = data.filter((o) => String(o.id).includes(search.trim()));
    return { total: data.length, data };
  }

  @Get('vendor/flash-sales')
  async listFlashSales(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const storeItems = await this.prisma.items.findMany({ where: { store_id: store.id }, select: { id: true, name: true, stock: true, price: true } });
    const ids = storeItems.map((i) => i.id);
    if (!ids.length) return { total: 0, data: [] };
    const rows = await this.prisma.flash_sale_items.findMany({ where: { item_id: { in: ids } }, orderBy: { id: 'desc' } });
    const iMap = new Map(storeItems.map((i) => [String(i.id), i]));
    let data = rows.map((r) => {
      const it = iMap.get(String(r.item_id));
      return {
        ...r,
        product_name: it?.name || `Item #${r.item_id}`,
        current_stock: it?.stock ?? 0,
        sold_amount: Number(r.sold || 0) * Number(r.price || it?.price || 0),
      };
    });
    if (search) data = data.filter((r) => r.product_name.toLowerCase().includes(search.toLowerCase()));
    return { total: data.length, data };
  }

  @Put('vendor/orders/:id/status')
  async updateOrderStatus(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: { order_status: string },
  ) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    const updated = await this.prisma.orders.updateMany({
      where: { id: BigInt(id), store_id: store.id },
      data: { order_status: body.order_status, updated_at: new Date() },
    });
    if (!updated.count) throw new NotFoundException('Order not found');
    return { message: 'Order status updated' };
  }

  @Get('vendor/items')
  async listItems(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const where: any = {
      store_id: store.id,
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    };
    const [rows, cats] = await Promise.all([
      this.prisma.items.findMany({ where, take: 200, orderBy: { id: 'desc' } }),
      this.prisma.categories.findMany({ select: { id: true, name: true } }),
    ]);
    const catMap = new Map(cats.map((c) => [String(c.id), c.name]));
    const data = rows.map((it) => ({
      ...it,
      category_name: it.category_id ? catMap.get(String(it.category_id)) || '-' : '-',
    }));
    return { total: data.length, data };
  }

  @Post('vendor/items')
  async createItem(@Headers('authorization') auth: string, @Body() body: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new BadRequestException('No store linked to vendor');
    const now = new Date();
    const item = await this.prisma.items.create({
      data: {
        name: body.name,
        description: body.description || '',
        image: body.image || 'def.png',
        category_id: body.category_id ? BigInt(body.category_id) : null,
        store_id: store.id,
        module_id: store.module_id,
        price: Number(body.price || 0),
        discount: Number(body.discount || 0),
        stock: Number(body.stock ?? 100),
        status: 1,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'Item created', item };
  }

  @Delete('vendor/items/:id')
  async deleteItem(@Headers('authorization') auth: string, @Param('id') id: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    await this.prisma.items.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
    return { message: 'Item deleted' };
  }

  @Get('vendor/wallet')
  async getWallet(@Headers('authorization') auth?: string) {
    const { vendor } = await this.getVendorFromHeader(auth);
    const [wallet, withdraws] = await Promise.all([
      this.prisma.store_wallets.findFirst({ where: { vendor_id: vendor.id } }),
      this.prisma.withdraw_requests.findMany({
        where: { vendor_id: vendor.id },
        orderBy: { id: 'desc' },
        take: 50,
      }),
    ]);
    return { wallet, withdraw_requests: withdraws };
  }

  @Post('vendor/withdraw-requests')
  async requestWithdraw(@Headers('authorization') auth: string, @Body() body: { amount: number; transaction_note?: string }) {
    const { vendor } = await this.getVendorFromHeader(auth);
    const now = new Date();
    const reqRow = await this.prisma.withdraw_requests.create({
      data: {
        vendor_id: vendor.id,
        amount: Number(body.amount || 0),
        transaction_note: body.transaction_note || 'Vendor withdraw request',
        approved: 0,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'Withdraw request submitted', request: reqRow };
  }

  @Get('vendor/deliverymen')
  async listDeliverymen(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const where: any = { store_id: store.id };
    if (search) {
      where.OR = [
        { f_name: { contains: search, mode: 'insensitive' } },
        { l_name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }
    const data = await this.prisma.delivery_men.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
    return { total: data.length, data };
  }

  @Post('vendor/deliverymen')
  async createDeliveryman(@Headers('authorization') auth: string, @Body() b: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new BadRequestException('Store not found');
    const hash = await bcrypt.hash(String(b.password || '12345678'), 10);
    const created = await this.prisma.delivery_men.create({
      data: {
        f_name: String(b.f_name || '').trim(),
        l_name: String(b.l_name || '').trim(),
        phone: String(b.phone || `${Date.now()}`.slice(-10)).trim(),
        email: b.email || null,
        identity_number: b.identity_number || null,
        identity_type: b.identity_type || 'passport',
        password: hash,
        store_id: store.id,
        zone_id: store.zone_id,
        type: 'restaurant_wise',
        status: 1,
        active: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Deliveryman added successfully!', data: created };
  }

  @Delete('vendor/deliverymen/:id')
  async deleteDeliveryman(@Headers('authorization') auth: string, @Param('id') id: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    await this.prisma.delivery_men.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
    return { message: 'Deliveryman deleted' };
  }

  @Get('vendor/campaigns')
  async listCampaigns(@Headers('authorization') auth?: string, @Query('type') type = 'basic', @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    if (type === 'item') {
      const where: any = { store_id: store.id };
      if (search) where.title = { contains: search, mode: 'insensitive' };
      const data = await this.prisma.item_campaigns.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
      return { total: data.length, data };
    }
    const where: any = { module_id: store.module_id };
    if (search) where.title = { contains: search, mode: 'insensitive' };
    const data = await this.prisma.campaigns.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
    return { total: data.length, data };
  }

  @Get('vendor/coupons')
  async listCoupons(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const where: any = { store_id: store.id };
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }
    const data = await this.prisma.coupons.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
    return { total: data.length, data };
  }

  @Post('vendor/coupons')
  async createCoupon(@Headers('authorization') auth: string, @Body() b: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new BadRequestException('Store not found');
    const created = await this.prisma.coupons.create({
      data: {
        title: String(b.title || '').trim(),
        code: String(b.code || Math.random().toString(36).slice(2, 10).toUpperCase()).trim(),
        coupon_type: b.coupon_type || 'default',
        start_date: b.start_date ? new Date(b.start_date) : new Date(),
        expire_date: b.expire_date ? new Date(b.expire_date) : new Date(Date.now() + 30 * 86400000),
        min_purchase: Number(b.min_purchase || 0),
        max_discount: Number(b.max_discount || 0),
        discount: Number(b.discount || 0),
        discount_type: b.discount_type || 'amount',
        limit: Number(b.limit || 1),
        store_id: store.id,
        module_id: store.module_id,
        created_by: 'store',
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Coupon created successfully!', data: created };
  }

  @Delete('vendor/coupons/:id')
  async deleteCoupon(@Headers('authorization') auth: string, @Param('id') id: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    await this.prisma.coupons.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
    return { message: 'Coupon deleted' };
  }

  @Get('vendor/banners')
  async listBanners(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const where: any = { created_by: 'store', data: String(store.id) };
    if (search) where.title = { contains: search, mode: 'insensitive' };
    const data = await this.prisma.banners.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
    return { total: data.length, data };
  }

  @Post('vendor/banners')
  async createBanner(@Headers('authorization') auth: string, @Body() b: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new BadRequestException('Store not found');
    const created = await this.prisma.banners.create({
      data: {
        title: String(b.title || '').trim(),
        type: 'store_wise',
        default_link: b.default_link || '',
        image: b.image || 'def.png',
        data: String(store.id),
        zone_id: store.zone_id ?? BigInt(4),
        module_id: store.module_id,
        created_by: 'store',
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Banner added successfully!', data: created };
  }

  @Delete('vendor/banners/:id')
  async deleteBanner(@Headers('authorization') auth: string, @Param('id') id: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    await this.prisma.banners.deleteMany({ where: { id: BigInt(id), data: String(store.id) } });
    return { message: 'Banner deleted' };
  }

  @Get('vendor/advertisements')
  async listAdvertisements(@Headers('authorization') auth?: string, @Query('type') type = 'all') {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const where: any = { store_id: store.id };
    if (type === 'pending') where.status = 'pending';
    const data = await this.prisma.advertisements.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
    return { total: data.length, data };
  }

  @Post('vendor/advertisements')
  async createAdvertisement(@Headers('authorization') auth: string, @Body() b: any) {
    const { vendor, store } = await this.getVendorFromHeader(auth);
    if (!store) throw new BadRequestException('Store not found');
    const created = await this.prisma.advertisements.create({
      data: {
        store_id: store.id,
        module_id: store.module_id,
        add_type: b.add_type || 'store_promotion',
        title: String(b.title || '').trim(),
        description: String(b.description || '').trim(),
        start_date: b.start_date ? new Date(b.start_date) : new Date(),
        end_date: b.end_date ? new Date(b.end_date) : new Date(Date.now() + 10 * 86400000),
        status: 'pending',
        is_rating_active: b.is_rating_active ? 1 : 0,
        is_review_active: b.is_review_active ? 1 : 0,
        created_by_id: vendor.id,
        created_by_type: 'App\\Models\\Vendor',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Advertisement submitted for approval!', data: created };
  }

  @Put('vendor/store-config')
  async updateStoreConfig(@Headers('authorization') auth: string, @Body() b: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    const data: any = { updated_at: new Date() };
    const intFields = ['active', 'schedule_order', 'delivery', 'take_away', 'free_delivery'];
    for (const f of intFields) {
      if (b[f] !== undefined) data[f] = Number(b[f]);
    }
    if (b.minimum_order !== undefined) data.minimum_order = Number(b.minimum_order);
    if (b.minimum_shipping_charge !== undefined) data.minimum_shipping_charge = Number(b.minimum_shipping_charge);
    if (b.per_km_shipping_charge !== undefined) data.per_km_shipping_charge = Number(b.per_km_shipping_charge);
    if (b.maximum_shipping_charge !== undefined) data.maximum_shipping_charge = Number(b.maximum_shipping_charge);
    if (b.delivery_time !== undefined) data.delivery_time = String(b.delivery_time);
    if (b.gst !== undefined) data.gst = String(b.gst);
    if (b.meta_title !== undefined) data.meta_title = String(b.meta_title);
    if (b.meta_description !== undefined) data.meta_description = String(b.meta_description);
    const updated = await this.prisma.stores.update({ where: { id: store.id }, data });
    return { message: 'Store configuration updated!', data: updated };
  }

  @Put('vendor/announcement')
  async updateAnnouncement(@Headers('authorization') auth: string, @Body() b: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    const updated = await this.prisma.stores.update({
      where: { id: store.id },
      data: {
        announcement: b.announcement ? 1 : 0,
        announcement_message: String(b.announcement_message || ''),
        updated_at: new Date(),
      },
    });
    return { message: 'Announcement updated!', data: updated };
  }

  @Get('vendor/business-plan')
  async getBusinessPlan(@Headers('authorization') auth?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { data: null };
    const [sub, txns] = await Promise.all([
      this.prisma.store_subscriptions.findFirst({ where: { store_id: store.id }, orderBy: { id: 'desc' } }),
      this.prisma.subscription_transactions.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take: 50 }),
    ]);
    const pkgId = sub?.package_id ?? store.package_id;
    const pkg = pkgId ? await this.prisma.subscription_packages.findUnique({ where: { id: pkgId } }) : null;
    const totalBill = txns.reduce((s, t) => s + Number(t.paid_amount || 0), 0);
    const isExpired = sub?.expiry_date ? new Date(sub.expiry_date) < new Date() : false;
    return {
      data: {
        store_name: store.name,
        model: store.store_business_model,
        is_active: !isExpired && store.store_business_model === 'subscription',
        package_name: pkg?.package_name || 'Standard Plan',
        price: Number(pkg?.price ?? 0),
        validity: sub?.validity ?? pkg?.validity ?? 0,
        expiry_date: sub?.expiry_date || null,
        total_bill: Math.round(totalBill),
        uses_count: sub?.total_package_renewed ?? txns.length ?? 0,
        max_order: sub?.max_order || pkg?.max_order || 'unlimited',
        max_product: sub?.max_product || pkg?.max_product || 'unlimited',
        transactions: txns,
      },
    };
  }

  @Get('vendor/reviews')
  async listReviews(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const items = await this.prisma.items.findMany({ where: { store_id: store.id }, select: { id: true, name: true } });
    const ids = items.map((i) => i.id);
    if (!ids.length) return { total: 0, data: [] };
    const rows = await this.prisma.reviews.findMany({ where: { item_id: { in: ids } }, orderBy: { id: 'desc' }, take: 100 });
    const map = new Map(items.map((i) => [String(i.id), i.name]));
    let data = rows.map((r) => ({ ...r, item_name: map.get(String(r.item_id)) || `Item #${r.item_id}` }));
    if (search) data = data.filter((r) => r.item_name.toLowerCase().includes(search.toLowerCase()));
    return { total: data.length, data };
  }

  @Get('vendor/expenses')
  async listExpenses(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const rows = await this.prisma.expenses.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take: 200 });
    const userIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as bigint[];
    const users = userIds.length
      ? await this.prisma.users.findMany({ where: { id: { in: userIds } }, select: { id: true, f_name: true, l_name: true } })
      : [];
    const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
    let data = rows.map((e) => ({
      ...e,
      amount: Number(e.amount || 0),
      customer_name: e.user_id ? uMap.get(String(e.user_id)) || null : null,
    }));
    if (search) data = data.filter((e) => String(e.order_id || '').includes(search));
    return { total: data.length, data };
  }

  @Get('vendor/disbursements')
  async listDisbursements(@Headers('authorization') auth?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, summary: { pending: 0, completed: 0, canceled: 0 }, data: [] };
    const rows = await this.prisma.disbursement_details.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take: 100 });
    const pending = rows.filter((r) => r.status === 'pending').reduce((s, r) => s + Number(r.disbursement_amount || 0), 0);
    const completed = rows.filter((r) => r.status === 'completed').reduce((s, r) => s + Number(r.disbursement_amount || 0), 0);
    const canceled = rows.filter((r) => r.status === 'canceled').reduce((s, r) => s + Number(r.disbursement_amount || 0), 0);
    return { total: rows.length, summary: { pending, completed, canceled }, data: rows };
  }

  @Get('vendor/employee-roles')
  async listEmpRoles(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, data: [] };
    const where: any = { store_id: store.id };
    if (search) where.name = { contains: search, mode: 'insensitive' };
    const data = await this.prisma.employee_roles.findMany({ where, orderBy: { id: 'desc' }, take: 100 });
    return { total: data.length, data };
  }

  @Post('vendor/employee-roles')
  async createEmpRole(@Headers('authorization') auth: string, @Body() b: any) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new BadRequestException('Store not found');
    const created = await this.prisma.employee_roles.create({
      data: {
        name: String(b.name || '').trim(),
        modules: JSON.stringify(Array.isArray(b.modules) ? b.modules : []),
        store_id: store.id,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Role created!', data: created };
  }

  @Delete('vendor/employee-roles/:id')
  async deleteEmpRole(@Headers('authorization') auth: string, @Param('id') id: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    await this.prisma.employee_roles.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
    return { message: 'Role deleted' };
  }

  @Get('vendor/employees')
  async listVendorEmployees(@Headers('authorization') auth?: string, @Query('search') search?: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) return { total: 0, roles: [], data: [] };
    const where: any = { store_id: store.id };
    if (search) {
      where.OR = [
        { f_name: { contains: search, mode: 'insensitive' } },
        { l_name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    const [emps, roles] = await Promise.all([
      this.prisma.vendor_employees.findMany({ where, orderBy: { id: 'desc' }, take: 100 }),
      this.prisma.employee_roles.findMany({ where: { store_id: store.id } }),
    ]);
    const rMap = new Map(roles.map((r) => [String(r.id), r.name]));
    const data = emps.map((e) => ({ ...e, role_name: rMap.get(String(e.employee_role_id)) || 'Employee' }));
    return { total: data.length, roles, data };
  }

  @Post('vendor/employees')
  async createVendorEmployee(@Headers('authorization') auth: string, @Body() b: any) {
    const { vendor, store } = await this.getVendorFromHeader(auth);
    if (!store) throw new BadRequestException('Store not found');
    const hash = await bcrypt.hash(String(b.password || '12345678'), 10);
    const created = await this.prisma.vendor_employees.create({
      data: {
        f_name: String(b.f_name || '').trim(),
        l_name: String(b.l_name || '').trim(),
        phone: String(b.phone || '').trim(),
        email: String(b.email || '').trim().toLowerCase(),
        employee_role_id: BigInt(b.employee_role_id || 1),
        vendor_id: vendor.id,
        store_id: store.id,
        password: hash,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Employee added successfully!', data: created };
  }

  @Delete('vendor/employees/:id')
  async deleteVendorEmployee(@Headers('authorization') auth: string, @Param('id') id: string) {
    const { store } = await this.getVendorFromHeader(auth);
    if (!store) throw new NotFoundException('Store not found');
    await this.prisma.vendor_employees.deleteMany({ where: { id: BigInt(id), store_id: store.id } });
    return { message: 'Employee deleted' };
  }

  @Put('vendor/profile')
  async updateProfile(@Headers('authorization') auth: string, @Body() b: any) {
    const { vendor } = await this.getVendorFromHeader(auth);
    const updated = await this.prisma.vendors.update({
      where: { id: vendor.id },
      data: {
        f_name: b.f_name !== undefined ? String(b.f_name).trim() : vendor.f_name,
        l_name: b.l_name !== undefined ? String(b.l_name).trim() : vendor.l_name,
        phone: b.phone !== undefined ? String(b.phone).trim() : vendor.phone,
        email: b.email !== undefined ? String(b.email).trim() : vendor.email,
        updated_at: new Date(),
      },
    });
    return { message: 'Profile updated successfully!', vendor: updated };
  }

  @Put('vendor/profile/password')
  async updatePassword(@Headers('authorization') auth: string, @Body() b: any) {
    const { vendor } = await this.getVendorFromHeader(auth);
    if (!b.password || String(b.password).length < 6) {
      throw new BadRequestException('Password must be at least 6 characters');
    }
    if (b.password !== b.confirm_password) {
      throw new BadRequestException('Password and confirm password do not match');
    }
    const hash = await bcrypt.hash(String(b.password), 10);
    await this.prisma.vendors.update({
      where: { id: vendor.id },
      data: { password: hash, updated_at: new Date() },
    });
    return { message: 'Password updated successfully!' };
  }
}
