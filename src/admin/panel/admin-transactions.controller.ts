import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('admin/transactions')
@UseGuards(AuthGuard)
export class AdminTransactionsController {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== 1. DISBURSEMENTS (STORE & DM) ====================
  private async recalculateParentDisbursementStatus(disbursementId: bigint) {
    const details = await this.prisma.disbursement_details.findMany({
      where: { disbursement_id: disbursementId },
      select: { status: true },
    });
    if (!details.length) return;
    const allCompleted = details.every((d) => d.status === 'completed');
    const allCanceled = details.every((d) => d.status === 'canceled');
    const anyCompleted = details.some((d) => d.status === 'completed');
    const nextStatus = allCompleted
      ? 'completed'
      : allCanceled
        ? 'canceled'
        : anyCompleted
          ? 'partially_completed'
          : 'pending';
    await this.prisma.disbursements.update({
      where: { id: disbursementId },
      data: { status: nextStatus, updated_at: new Date() },
    });
  }

  @Get('disbursements')
  async disbursements(
    @Query('for') createdFor = 'store',
    @Query('status') status = 'all',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = { created_for: createdFor };
    if (status && status !== 'all') where.status = status;
    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(100, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;
    const [total, rows] = await Promise.all([
      this.prisma.disbursements.count({ where }),
      this.prisma.disbursements.findMany({ where, orderBy: { id: 'desc' }, skip, take }),
    ]);
    return { total, page: pageNum, limit: take, data: rows };
  }

  @Get('disbursements/:id')
  async disbursementView(
    @Param('id') id: string,
    @Query('module_id') moduleId?: string,
    @Query('store_id') storeId?: string,
    @Query('deliveryman_id') deliverymanId?: string,
    @Query('payment_method_id') paymentMethodId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const disbId = BigInt(id);
    const disbursement = await this.prisma.disbursements.findUnique({ where: { id: disbId } });
    if (!disbursement) throw new NotFoundException('Disbursement not found');

    const isDm = disbursement.created_for === 'delivery_man';
    const [details, modules, stores, deliveryMen, dwMethods, withdrawMethods] = await Promise.all([
      this.prisma.disbursement_details.findMany({ where: { disbursement_id: disbId }, orderBy: { id: 'desc' } }),
      this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
      this.prisma.stores.findMany({ select: { id: true, name: true, phone: true, module_id: true }, orderBy: { name: 'asc' } }),
      this.prisma.delivery_men.findMany({ select: { id: true, f_name: true, l_name: true, phone: true } }),
      this.prisma.disbursement_withdrawal_methods.findMany(),
      this.prisma.withdrawal_methods.findMany({ where: { is_active: 1 }, select: { id: true, method_name: true } }),
    ]);

    const sMap = new Map(stores.map((s) => [String(s.id), s]));
    const dmMap = new Map(deliveryMen.map((d) => [String(d.id), d]));
    const mMap = new Map(dwMethods.map((m) => [String(m.id), m]));

    let items = details
      .filter((d) => {
        if (!isDm) {
          const st = d.store_id ? sMap.get(String(d.store_id)) : null;
          if (moduleId && moduleId !== 'all' && (!st || String(st.module_id) !== String(moduleId))) return false;
          if (storeId && storeId !== 'all' && String(d.store_id) !== String(storeId)) return false;
        } else {
          if (deliverymanId && deliverymanId !== 'all' && String(d.delivery_man_id) !== String(deliverymanId)) return false;
        }
        if (paymentMethodId && paymentMethodId !== 'all') {
          const m = mMap.get(String(d.payment_method));
          if (!m || String(m.withdrawal_method_id) !== String(paymentMethodId)) return false;
        }
        return true;
      })
      .map((d) => {
        const st = d.store_id ? sMap.get(String(d.store_id)) : null;
        const dm = d.delivery_man_id ? dmMap.get(String(d.delivery_man_id)) : null;
        const m = mMap.get(String(d.payment_method));
        let fields: Record<string, any> = {};
        if (m?.method_fields) {
          try {
            fields = JSON.parse(m.method_fields);
          } catch {
            fields = {};
          }
        }
        return {
          id: d.id,
          disbursement_id: d.disbursement_id,
          entity_id: isDm ? d.delivery_man_id : d.store_id,
          entity_name: isDm
            ? dm
              ? `${dm.f_name || ''} ${dm.l_name || ''}`.trim()
              : 'Deliveryman'
            : st?.name || 'Store',
          entity_phone: isDm ? dm?.phone || '' : st?.phone || '',
          disbursement_amount: Number(d.disbursement_amount || 0),
          method_name: m?.method_name || 'N/A',
          method_fields: fields,
          status: d.status,
          created_at: d.created_at,
        };
      });

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (it) => it.entity_name.toLowerCase().includes(q) || it.entity_phone.toLowerCase().includes(q),
      );
    }

    const total = items.length;
    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(200, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;

    return {
      disbursement,
      total,
      page: pageNum,
      limit: take,
      modules,
      stores: stores.slice(0, 300),
      delivery_men: deliveryMen.slice(0, 300),
      payment_methods: withdrawMethods,
      data: items.slice(skip, skip + take),
    };
  }

  @Patch('disbursement/:id/status')
  async updateDisbursementStatus(@Param('id') id: string, @Body('status') status: string) {
    const disbId = BigInt(id);
    const next = ['pending', 'processing', 'completed', 'partially_completed', 'canceled'].includes(status)
      ? status
      : 'pending';
    const updated = await this.prisma.disbursements.update({
      where: { id: disbId },
      data: { status: next, updated_at: new Date() },
    });
    return { message: `Disbursement marked as ${next}`, data: updated };
  }

  @Put('disbursement-details/:id/status')
  async updateDisbursementDetailStatus(@Param('id') id: string, @Body('status') status: string) {
    const detailId = BigInt(id);
    const next = ['pending', 'completed', 'canceled'].includes(status) ? status : 'pending';
    const updated = await this.prisma.disbursement_details.update({
      where: { id: detailId },
      data: { status: next, updated_at: new Date() },
    });
    await this.recalculateParentDisbursementStatus(updated.disbursement_id);
    return { message: `Status updated to ${next}`, data: updated };
  }

  @Put('disbursements/:id/bulk-status')
  async bulkDisbursementDetailStatus(
    @Param('id') id: string,
    @Body() b: { detail_ids?: (string | number)[]; status?: string },
  ) {
    const disbId = BigInt(id);
    const ids = (b.detail_ids || []).map((x) => BigInt(x));
    if (!ids.length) throw new BadRequestException('Select at least one item');
    const next = b.status === 'completed' ? 'completed' : 'canceled';
    await this.prisma.disbursement_details.updateMany({
      where: { id: { in: ids }, disbursement_id: disbId },
      data: { status: next, updated_at: new Date() },
    });
    await this.recalculateParentDisbursementStatus(disbId);
    return { message: `Selected disbursements marked as ${next}` };
  }

  @Post('store-disbursement/generate')
  async generateStoreDisbursement() {
    const wallets = await this.prisma.store_wallets.findMany();
    const eligible = wallets.filter(
      (w) =>
        Number(w.total_earning || 0) -
          (Number(w.total_withdrawn || 0) + Number(w.pending_withdraw || 0) + Number(w.collected_cash || 0)) >
        0,
    );
    if (!eligible.length) {
      return { message: 'No eligible stores with withdrawable balance right now' };
    }
    const defaultMethod = await this.prisma.disbursement_withdrawal_methods.findFirst({
      where: { store_id: { not: null } },
    });
    const totalAmount = eligible.reduce(
      (s, w) =>
        s +
        Math.max(
          0,
          Number(w.total_earning || 0) -
            (Number(w.total_withdrawn || 0) + Number(w.pending_withdraw || 0) + Number(w.collected_cash || 0)),
        ),
      0,
    );
    const created = await this.prisma.disbursements.create({
      data: {
        title: `Disbursement #${Date.now().toString().slice(-5)}`,
        total_amount: totalAmount,
        status: 'pending',
        created_for: 'store',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    if (defaultMethod) {
      for (const w of eligible) {
        const amt =
          Number(w.total_earning || 0) -
          (Number(w.total_withdrawn || 0) + Number(w.pending_withdraw || 0) + Number(w.collected_cash || 0));
        if (amt > 0) {
          await this.prisma.disbursement_details.create({
            data: {
              disbursement_id: created.id,
              store_id: w.vendor_id,
              disbursement_amount: amt,
              payment_method: defaultMethod.id,
              status: 'pending',
              created_at: new Date(),
              updated_at: new Date(),
            },
          });
        }
      }
    }
    return { message: 'Store disbursement generated successfully', data: created };
  }

  @Post('dm-disbursement/generate')
  async generateDmDisbursement() {
    const wallets = await this.prisma.delivery_man_wallets.findMany();
    const eligible = wallets.filter(
      (w) =>
        Number(w.total_earning || 0) -
          (Number(w.total_withdrawn || 0) + Number(w.pending_withdraw || 0) + Number(w.collected_cash || 0)) >
        0,
    );
    if (!eligible.length) {
      return { message: 'No eligible deliverymen with withdrawable balance right now' };
    }
    const defaultMethod = await this.prisma.disbursement_withdrawal_methods.findFirst({
      where: { delivery_man_id: { not: null } },
    });
    const totalAmount = eligible.reduce(
      (s, w) =>
        s +
        Math.max(
          0,
          Number(w.total_earning || 0) -
            (Number(w.total_withdrawn || 0) + Number(w.pending_withdraw || 0) + Number(w.collected_cash || 0)),
        ),
      0,
    );
    const created = await this.prisma.disbursements.create({
      data: {
        title: `DM Disbursement #${Date.now().toString().slice(-5)}`,
        total_amount: totalAmount,
        status: 'pending',
        created_for: 'delivery_man',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    if (defaultMethod) {
      for (const w of eligible) {
        const amt =
          Number(w.total_earning || 0) -
          (Number(w.total_withdrawn || 0) + Number(w.pending_withdraw || 0) + Number(w.collected_cash || 0));
        if (amt > 0) {
          await this.prisma.disbursement_details.create({
            data: {
              disbursement_id: created.id,
              delivery_man_id: w.delivery_man_id,
              disbursement_amount: amt,
              payment_method: defaultMethod.id,
              status: 'pending',
              created_at: new Date(),
              updated_at: new Date(),
            },
          });
        }
      }
    }
    return { message: 'Deliveryman disbursement generated successfully', data: created };
  }

  // ==================== 2. COLLECT CASH (ACCOUNT TRANSACTIONS) ====================
  @Get('account-transactions')
  async accountTransactions(@Query('search') search?: string) {
    const where: any = {};
    if (search) where.ref = { contains: search, mode: 'insensitive' };
    const [rows, stores, dms] = await Promise.all([
      this.prisma.account_transactions.findMany({ where, orderBy: { id: 'desc' } }),
      this.prisma.stores.findMany({ select: { id: true, name: true }, take: 200 }),
      this.prisma.delivery_men.findMany({ select: { id: true, f_name: true, l_name: true }, take: 200 }),
    ]);
    const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
    const dMap = new Map(dms.map((d) => [String(d.id), `${d.f_name || ''} ${d.l_name || ''}`.trim()]));
    const data = rows.map((r) => ({
      ...r,
      amount: Number(r.amount || 0),
      from_name: r.from_type === 'store' ? sMap.get(String(r.from_id)) || 'Store' : dMap.get(String(r.from_id)) || 'Deliveryman',
    }));
    return { total: data.length, stores, delivery_men: dms, data };
  }

  @Post('account-transactions')
  async createAccountTxn(@Body() b: any) {
    if (!b.from_id || !b.amount) throw new BadRequestException('Select store/deliveryman and amount');
    const created = await this.prisma.account_transactions.create({
      data: {
        from_type: b.from_type || 'deliveryman',
        from_id: BigInt(b.from_id),
        current_balance: 0,
        amount: Number(b.amount),
        method: b.method || 'Cash',
        ref: b.ref || null,
        type: 'collected',
        created_by: 'admin',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Cash collected successfully', data: created };
  }

  // ==================== 3. PROVIDE DELIVERYMAN EARNINGS ====================
  @Get('provide-dm-earnings')
  async provideDmEarnings(@Query('search') search?: string) {
    const [rows, dms] = await Promise.all([
      this.prisma.provide_d_m_earnings.findMany({ orderBy: { id: 'desc' } }),
      this.prisma.delivery_men.findMany({ select: { id: true, f_name: true, l_name: true }, take: 200 }),
    ]);
    const dMap = new Map(dms.map((d) => [String(d.id), `${d.f_name || ''} ${d.l_name || ''}`.trim()]));
    let data = rows.map((r) => ({
      ...r,
      amount: Number(r.amount || 0),
      dm_name: dMap.get(String(r.delivery_man_id)) || 'Deliveryman',
    }));
    if (search) {
      const q = search.toLowerCase();
      data = data.filter((r) => r.dm_name.toLowerCase().includes(q));
    }
    return { total: data.length, delivery_men: dms, data };
  }

  @Post('provide-dm-earnings')
  async createProvideDmEarning(@Body() b: any) {
    if (!b.delivery_man_id || !b.amount) throw new BadRequestException('Deliveryman and amount required');
    const created = await this.prisma.provide_d_m_earnings.create({
      data: {
        delivery_man_id: BigInt(b.delivery_man_id),
        amount: Number(b.amount),
        method: b.method || 'cash',
        ref: b.ref || null,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Deliveryman earning provided', data: created };
  }

  // ==================== 4. WITHDRAW METHODS ====================
  private parseMethodFields(raw?: string | null): any[] {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  @Get('withdraw-methods')
  async withdrawMethods(
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = {};
    if (search && search.trim()) where.method_name = { contains: search.trim(), mode: 'insensitive' };
    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(100, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;
    const [total, rows] = await Promise.all([
      this.prisma.withdrawal_methods.count({ where }),
      this.prisma.withdrawal_methods.findMany({ where, orderBy: { id: 'desc' }, skip, take }),
    ]);
    return {
      total,
      page: pageNum,
      limit: take,
      data: rows.map((r) => ({ ...r, parsed_fields: this.parseMethodFields(r.method_fields) })),
    };
  }

  @Get('withdraw-methods/:id')
  async withdrawMethodDetail(@Param('id') id: string) {
    const row = await this.prisma.withdrawal_methods.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw new NotFoundException('Withdraw method not found');
    return { data: { ...row, parsed_fields: this.parseMethodFields(row.method_fields) } };
  }

  @Post('withdraw-methods')
  async createWithdrawMethod(@Body() b: any) {
    if (!b.method_name || !String(b.method_name).trim()) {
      throw new BadRequestException('Method name is required');
    }
    const isDefault = b.is_default ? 1 : 0;
    if (isDefault === 1) {
      await this.prisma.withdrawal_methods.updateMany({ data: { is_default: 0 } });
    }
    const fields = Array.isArray(b.method_fields)
      ? b.method_fields.map((f: any) => ({
          input_type: f.input_type || 'string',
          input_name: String(f.input_name || '').trim().toLowerCase().replace(/\s+/g, '_'),
          placeholder: String(f.placeholder || '').trim(),
          is_required: f.is_required ? 1 : 0,
        }))
      : [];
    const created = await this.prisma.withdrawal_methods.create({
      data: {
        method_name: String(b.method_name).trim(),
        method_fields: JSON.stringify(fields),
        is_default: isDefault,
        is_active: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Withdraw method created successfully', data: created };
  }

  @Put('withdraw-methods/:id')
  async updateWithdrawMethod(@Param('id') id: string, @Body() b: any) {
    const mid = BigInt(id);
    const existing = await this.prisma.withdrawal_methods.findUnique({ where: { id: mid } });
    if (!existing) throw new NotFoundException('Withdraw method not found');
    if (!b.method_name || !String(b.method_name).trim()) {
      throw new BadRequestException('Method name is required');
    }
    const isDefault = b.is_default ? 1 : 0;
    if (isDefault === 1) {
      await this.prisma.withdrawal_methods.updateMany({ where: { NOT: { id: mid } }, data: { is_default: 0 } });
    }
    const fields = Array.isArray(b.method_fields)
      ? b.method_fields.map((f: any) => ({
          input_type: f.input_type || 'string',
          input_name: String(f.input_name || '').trim().toLowerCase().replace(/\s+/g, '_'),
          placeholder: String(f.placeholder || '').trim(),
          is_required: f.is_required ? 1 : 0,
        }))
      : this.parseMethodFields(existing.method_fields);
    const updated = await this.prisma.withdrawal_methods.update({
      where: { id: mid },
      data: {
        method_name: String(b.method_name).trim(),
        method_fields: JSON.stringify(fields),
        is_default: isDefault,
        updated_at: new Date(),
      },
    });
    return { message: 'Withdraw method updated successfully', data: updated };
  }

  @Put('withdraw-methods/:id/status')
  async toggleWithdrawMethod(@Param('id') id: string, @Body('is_active') isActive: number) {
    const updated = await this.prisma.withdrawal_methods.update({
      where: { id: BigInt(id) },
      data: { is_active: Number(isActive) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated successfully', data: updated };
  }

  @Put('withdraw-methods/:id/default')
  async setDefaultWithdrawMethod(@Param('id') id: string, @Body('status') status: number) {
    const mid = BigInt(id);
    if (!Number(status)) {
      throw new BadRequestException('At least one default withdraw method is required');
    }
    await this.prisma.withdrawal_methods.updateMany({ data: { is_default: 0 } });
    const updated = await this.prisma.withdrawal_methods.update({
      where: { id: mid },
      data: { is_default: 1, is_active: 1, updated_at: new Date() },
    });
    return { message: 'Default Method updated successfully', data: updated };
  }

  @Delete('withdraw-methods/:id')
  async deleteWithdrawMethod(@Param('id') id: string) {
    const mid = BigInt(id);
    const existing = await this.prisma.withdrawal_methods.findUnique({ where: { id: mid } });
    if (existing?.is_default === 1) {
      throw new BadRequestException('Cannot delete the default withdraw method');
    }
    await this.prisma.withdrawal_methods.delete({ where: { id: mid } });
    return { message: 'Withdraw method deleted successfully' };
  }

  // ==================== 5. TRANSACTION REPORT (DAY-WISE) ====================
  private buildReportDateRange(filter?: string, from?: string, to?: string): { gte?: Date; lte?: Date } | null {
    const now = new Date();
    if (filter === 'this_year') {
      return { gte: new Date(now.getFullYear(), 0, 1), lte: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999) };
    }
    if (filter === 'previous_year') {
      return {
        gte: new Date(now.getFullYear() - 1, 0, 1),
        lte: new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999),
      };
    }
    if (filter === 'this_month') {
      return { gte: new Date(now.getFullYear(), now.getMonth(), 1), lte: now };
    }
    if (filter === 'this_week') {
      const start = new Date(now);
      start.setDate(now.getDate() - now.getDay());
      start.setHours(0, 0, 0, 0);
      return { gte: start, lte: now };
    }
    if (filter === 'custom' && (from || to)) {
      const r: { gte?: Date; lte?: Date } = {};
      if (from) r.gte = new Date(`${from}T00:00:00.000Z`);
      if (to) r.lte = new Date(`${to}T23:59:59.999Z`);
      return r;
    }
    return null;
  }

  @Get('report/day-wise')
  async dayWiseReport(
    @Query('module_id') moduleId?: string,
    @Query('zone_id') zoneId?: string,
    @Query('store_id') storeId?: string,
    @Query('filter') filter?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = {};
    if (moduleId && moduleId !== 'all') where.module_id = BigInt(moduleId);
    if (zoneId && zoneId !== 'all') where.zone_id = BigInt(zoneId);
    if (search && /^\d+$/.test(search.trim())) where.order_id = BigInt(search.trim());
    const dateRange = this.buildReportDateRange(filter, from, to);
    if (dateRange) where.created_at = dateRange;

    const [txns, orders, stores, users, modules, zones] = await Promise.all([
      this.prisma.order_transactions.findMany({ where, orderBy: { id: 'desc' }, take: 3000 }),
      this.prisma.orders.findMany({
        select: {
          id: true,
          user_id: true,
          store_id: true,
          payment_method: true,
          store_discount_amount: true,
          coupon_discount_amount: true,
          ref_bonus_amount: true,
          total_tax_amount: true,
          delivery_charge: true,
          order_amount: true,
          additional_charge: true,
          extra_packaging_amount: true,
        },
      }),
      this.prisma.stores.findMany({ select: { id: true, name: true, vendor_id: true }, orderBy: { name: 'asc' } }),
      this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
      this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
      this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);

    const oMap = new Map(orders.map((o) => [String(o.id), o]));
    const sById = new Map(stores.map((s) => [String(s.id), s.name]));
    const sByVendor = new Map(stores.map((s) => [String(s.vendor_id), s.name]));
    const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));

    let allRows = txns.map((t) => {
      const ord = oMap.get(String(t.order_id));
      const amt = Number(t.order_amount || 0);
      const sAmt = Number(t.store_amount || 0);
      const aCom = Number(t.admin_commission || 0) + Number(t.delivery_fee_comission || 0) - Number(t.admin_expense || 0);
      const dChg = Number(t.delivery_charge || 0);
      const dmTips = Number(t.dm_tips || 0);

      const sName =
        (ord?.store_id ? sById.get(String(ord.store_id)) : null) ||
        (t.vendor_id ? sByVendor.get(String(t.vendor_id)) : null) ||
        'Store';
      const cName = ord?.user_id ? uMap.get(String(ord.user_id)) || 'Invalid Customer Data' : 'Invalid Customer Data';
      const itemDiscount = Number(ord?.store_discount_amount || 0);
      const couponDiscount = Number(ord?.coupon_discount_amount || 0);
      const refDiscount = Number(ord?.ref_bonus_amount || t.ref_bonus_amount || 0);
      const totalItemAmt = amt + itemDiscount + couponDiscount + refDiscount - dChg - Number(t.tax || 0);

      return {
        id: t.id,
        order_id: t.order_id,
        store_id: ord?.store_id || null,
        customer_id: ord?.user_id || null,
        store_name: sName,
        customer_name: cName,
        total_item_amount: Math.max(0, totalItemAmt),
        item_discount: itemDiscount,
        coupon_discount: couponDiscount,
        referral_discount: refDiscount,
        discounted_amount: itemDiscount + couponDiscount + refDiscount,
        tax: Number(t.tax || 0),
        delivery_charge: dChg,
        order_amount: amt,
        admin_discount: Number(t.admin_expense || 0),
        store_discount: Number(t.discount_amount_by_store || itemDiscount),
        admin_commission: Number(t.admin_commission || 0),
        additional_charge: Number(t.additional_charge || 0),
        extra_packaging: Number(t.extra_packaging_amount || 0),
        dm_tips: dmTips,
        store_net_income: sAmt,
        admin_net_income: aCom,
        received_by: t.received_by || '-',
        payment_method: ord?.payment_method || '-',
        status: t.status || 'completed',
        created_at: t.created_at,
      };
    });

    if (storeId && storeId !== 'all') {
      allRows = allRows.filter((r) => String(r.store_id) === String(storeId));
    }

    let completed = 0;
    let refunded = 0;
    let adminEarning = 0;
    let storeEarning = 0;
    let dmEarning = 0;
    for (const r of allRows) {
      if (r.status === 'refunded') refunded += r.order_amount;
      else completed += r.order_amount;
      adminEarning += r.admin_net_income;
      storeEarning += r.store_net_income;
      dmEarning += r.delivery_charge + r.dm_tips;
    }

    const total = allRows.length;
    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(200, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;
    const data = allRows.slice(skip, skip + take);

    return {
      total,
      page: pageNum,
      limit: take,
      summary: { completed, refunded, admin_earning: adminEarning, store_earning: storeEarning, dm_earning: dmEarning },
      modules,
      zones,
      stores: stores.slice(0, 300),
      data,
    };
  }

  // ==================== 6. ITEM REPORT ====================
  @Get('report/item-wise')
  async itemWiseReport(
    @Query('module_id') moduleId?: string,
    @Query('zone_id') zoneId?: string,
    @Query('store_id') storeId?: string,
    @Query('category_id') categoryId?: string,
    @Query('filter') filter?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = {};
    if (moduleId && moduleId !== 'all') where.module_id = BigInt(moduleId);
    if (storeId && storeId !== 'all') where.store_id = BigInt(storeId);
    if (categoryId && categoryId !== 'all') where.category_id = BigInt(categoryId);
    if (search && search.trim()) where.name = { contains: search.trim(), mode: 'insensitive' };

    const detailWhere: any = {};
    const dateRange = this.buildReportDateRange(filter, from, to);
    if (dateRange) detailWhere.created_at = dateRange;

    const [items, modules, stores, categories, zones, details] = await Promise.all([
      this.prisma.items.findMany({ where, orderBy: { order_count: 'desc' }, take: 2000 }),
      this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
      this.prisma.stores.findMany({ select: { id: true, name: true, zone_id: true }, orderBy: { name: 'asc' } }),
      this.prisma.categories.findMany({ where: { position: 0 }, select: { id: true, name: true }, take: 300 }),
      this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.order_details.groupBy({
        by: ['item_id'],
        where: detailWhere,
        _sum: { quantity: true, price: true, discount_on_item: true },
      }),
    ]);

    const mMap = new Map(modules.map((m) => [String(m.id), m.module_name]));
    const sMap = new Map(stores.map((s) => [String(s.id), s]));
    const dMap = new Map<string, { qty: number; sold: number; disc: number }>();
    for (const d of details) {
      if (d.item_id) {
        dMap.set(String(d.item_id), {
          qty: Number(d._sum.quantity || 0),
          sold: Number(d._sum.price || 0) * Math.max(1, Number(d._sum.quantity || 1)),
          disc: Number(d._sum.discount_on_item || 0),
        });
      }
    }

    let allRows = items
      .filter((it) => {
        if (zoneId && zoneId !== 'all') {
          const st = sMap.get(String(it.store_id));
          if (!st || String(st.zone_id) !== String(zoneId)) return false;
        }
        const det = dMap.get(String(it.id));
        if (dateRange) return (det?.qty || 0) > 0;
        return (det?.qty || it.order_count || 0) > 0;
      })
      .map((it) => {
        const det = dMap.get(String(it.id));
        const sellCount = det?.qty || it.order_count || 0;
        const mrp = Number(it.price || 0);
        const totalSold = mrp * sellCount;
        const discGiven = det?.disc ? det.disc : 0;
        const avgSale = sellCount > 0 ? Math.max(0, Math.round((totalSold - discGiven) / sellCount)) : mrp;
        const st = sMap.get(String(it.store_id));
        return {
          id: it.id,
          name: it.name,
          image: it.image,
          module_name: mMap.get(String(it.module_id)) || '-',
          store_id: it.store_id,
          store_name: st?.name || '-',
          stock: it.stock ?? 0,
          sell_count: sellCount,
          mrp,
          total_amount_sold: totalSold,
          total_discount_given: discGiven,
          avg_sale_value: avgSale,
          avg_rating: Number(it.avg_rating || 0),
          rating_count: it.rating_count || 0,
        };
      });

    allRows.sort((a, b) => b.sell_count - a.sell_count);
    const total = allRows.length;
    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(200, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;
    const data = allRows.slice(skip, skip + take);

    return { total, page: pageNum, limit: take, modules, zones, stores: stores.slice(0, 300), categories, data };
  }

  // ==================== 7. STORE WISE REPORT (SUMMARY / SALES / ORDER) ====================
  @Get('report/store-wise')
  async storeWiseReport(
    @Query('tab') tab = 'summary',
    @Query('zone_id') zoneId?: string,
    @Query('store_id') storeId?: string,
    @Query('filter') filter?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const dateRange = this.buildReportDateRange(filter, from, to);
    const orderWhere: any = {};
    if (zoneId && zoneId !== 'all') orderWhere.zone_id = BigInt(zoneId);
    if (storeId && storeId !== 'all') orderWhere.store_id = BigInt(storeId);
    if (dateRange) orderWhere.created_at = dateRange;

    const storeWhere: any = {};
    if (zoneId && zoneId !== 'all') storeWhere.zone_id = BigInt(zoneId);

    const [stores, allStores, zones, orders, itemsCount, users, txns] = await Promise.all([
      this.prisma.stores.findMany({ where: storeWhere, select: { id: true, name: true, zone_id: true } }),
      this.prisma.stores.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 300 }),
      this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.orders.findMany({
        where: orderWhere,
        orderBy: { id: 'desc' },
        select: {
          id: true,
          user_id: true,
          store_id: true,
          order_status: true,
          payment_status: true,
          order_amount: true,
          total_tax_amount: true,
          store_discount_amount: true,
          coupon_discount_amount: true,
          delivery_charge: true,
          payment_method: true,
          created_at: true,
        },
      }),
      this.prisma.items.count(dateRange ? { where: { created_at: dateRange } } : undefined),
      tab !== 'summary' ? this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }) : [],
      tab === 'sales'
        ? this.prisma.order_transactions.findMany({
            where: dateRange ? { created_at: dateRange } : {},
            select: { order_id: true, admin_commission: true, delivery_fee_comission: true, admin_expense: true, store_amount: true },
          })
        : [],
    ]);

    let canceled = 0;
    let completed = 0;
    let incomplete = 0;
    let cashPay = 0;
    let digitalPay = 0;
    let walletPay = 0;
    let completedTotalAmt = 0;
    let totalOrderAmt = 0;
    let totalCanceledAmt = 0;
    let totalOngoingAmt = 0;
    let totalTax = 0;
    let totalCouponDisc = 0;
    let totalProductDisc = 0;

    const chartMap = new Map<string, number>();
    const storeAgg = new Map<string, { total: number; delivered: number; canceled: number; ongoing: number; amount: number; refund: number }>();

    for (const o of orders) {
      const amt = Number(o.order_amount || 0);
      const st = o.order_status || '';
      const dt = o.created_at ? new Date(o.created_at) : new Date();
      const bucket =
        filter === 'this_year' || filter === 'previous_year'
          ? dt.toLocaleString('en-US', { month: 'short' })
          : filter === 'this_month' || filter === 'this_week'
            ? dt.toISOString().slice(5, 10)
            : String(dt.getFullYear());
      chartMap.set(bucket, (chartMap.get(bucket) || 0) + amt);

      totalOrderAmt += amt;
      totalTax += Number(o.total_tax_amount || 0);
      totalCouponDisc += Number(o.coupon_discount_amount || 0);
      totalProductDisc += Number(o.store_discount_amount || 0);

      if (st === 'canceled' || st === 'failed') {
        canceled++;
        totalCanceledAmt += amt;
      } else if (st === 'delivered') {
        completed++;
        completedTotalAmt += amt;
        if (o.payment_method === 'cash_on_delivery') cashPay += amt;
        else if (o.payment_method === 'wallet') walletPay += amt;
        else digitalPay += amt;
      } else {
        incomplete++;
        totalOngoingAmt += amt;
      }

      if (o.store_id) {
        const k = String(o.store_id);
        const cur = storeAgg.get(k) || { total: 0, delivered: 0, canceled: 0, ongoing: 0, amount: 0, refund: 0 };
        cur.total++;
        cur.amount += amt;
        if (st === 'delivered') cur.delivered++;
        else if (st === 'canceled' || st === 'failed') cur.canceled++;
        else cur.ongoing++;
        if (st === 'refund_requested' || st === 'refunded') cur.refund++;
        storeAgg.set(k, cur);
      }
    }

    const chartEntries = Array.from(chartMap.entries());
    const yearlyChart = {
      labels: chartEntries.map((e) => e[0]),
      values: chartEntries.map((e) => Math.round(e[1])),
    };
    const paymentStats = { total: completedTotalAmt, cash: cashPay, digital: digitalPay, wallet: walletPay };

    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(200, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;

    const sNameMap = new Map(allStores.map((s) => [String(s.id), s.name]));
    const uNameMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));

    if (tab === 'sales') {
      const txMap = new Map(txns.map((t) => [String(t.order_id), t]));
      let totalCommission = 0;
      let salesRows = orders
        .filter((o) => o.order_status === 'delivered')
        .map((o) => {
          const t = txMap.get(String(o.id));
          const comm = t
            ? Number(t.admin_commission || 0) + Number(t.delivery_fee_comission || 0) - Number(t.admin_expense || 0)
            : 0;
          totalCommission += comm;
          return {
            id: o.id,
            order_id: o.id,
            store_id: o.store_id,
            store_name: o.store_id ? sNameMap.get(String(o.store_id)) || 'Store' : 'Store',
            customer_name: o.user_id ? uNameMap.get(String(o.user_id)) || 'Invalid Customer Data' : 'Invalid Customer Data',
            order_amount: Number(o.order_amount || 0),
            tax: Number(o.total_tax_amount || 0),
            admin_commission: comm,
            store_earning: Number(t?.store_amount || 0),
            created_at: o.created_at,
          };
        });
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        salesRows = salesRows.filter(
          (r) => String(r.order_id).includes(q) || r.store_name.toLowerCase().includes(q),
        );
      }
      return {
        tab,
        total: salesRows.length,
        page: pageNum,
        limit: take,
        zones,
        stores: allStores,
        sales_kpis: {
          gross_sale: completedTotalAmt,
          total_tax: totalTax,
          total_commission: totalCommission,
          avg_order_value: completed > 0 ? Math.round(completedTotalAmt / completed) : 0,
        },
        payment_stats: paymentStats,
        yearly_chart: yearlyChart,
        data: salesRows.slice(skip, skip + take),
      };
    }

    if (tab === 'order') {
      let orderRows = orders.map((o) => ({
        id: o.id,
        store_id: o.store_id,
        store_name: o.store_id ? sNameMap.get(String(o.store_id)) || 'Store' : 'Store',
        customer_name: o.user_id ? uNameMap.get(String(o.user_id)) || 'Invalid Customer Data' : 'Invalid Customer Data',
        order_amount: Number(o.order_amount || 0),
        item_discount: Number(o.store_discount_amount || 0),
        coupon_discount: Number(o.coupon_discount_amount || 0),
        tax: Number(o.total_tax_amount || 0),
        delivery_charge: Number(o.delivery_charge || 0),
        order_status: o.order_status,
        payment_status: o.payment_status,
        created_at: o.created_at,
      }));
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        orderRows = orderRows.filter(
          (r) => String(r.id).includes(q) || r.store_name.toLowerCase().includes(q),
        );
      }
      return {
        tab,
        total: orderRows.length,
        page: pageNum,
        limit: take,
        zones,
        stores: allStores,
        order_kpis: {
          total_order: orders.length,
          total_order_amount: totalOrderAmt,
          total_canceled: totalCanceledAmt,
          total_ongoing: totalOngoingAmt,
          total_delivered: completedTotalAmt,
          total_discount: totalCouponDisc + totalProductDisc,
          total_coupon_discount: totalCouponDisc,
          total_product_discount: totalProductDisc,
          avg_order_value: orders.length > 0 ? Math.round(totalOrderAmt / orders.length) : 0,
        },
        payment_stats: paymentStats,
        yearly_chart: yearlyChart,
        data: orderRows.slice(skip, skip + take),
      };
    }

    // Default tab: summary
    let storeRows = stores.map((s) => {
      const a = storeAgg.get(String(s.id)) || { total: 0, delivered: 0, canceled: 0, ongoing: 0, amount: 0, refund: 0 };
      const pct = (n: number) => (a.total > 0 ? Math.round((n / a.total) * 100) : 0);
      return {
        id: s.id,
        name: s.name,
        total_order: a.total,
        total_delivered: a.delivered,
        total_amount: a.amount,
        completion_rate: pct(a.delivered),
        ongoing_rate: pct(a.ongoing),
        cancelation_rate: pct(a.canceled),
        refund_request: a.refund,
      };
    });

    storeRows.sort((a, b) => b.total_order - a.total_order);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      storeRows = storeRows.filter((s) => s.name.toLowerCase().includes(q));
    }

    return {
      tab: 'summary',
      total: storeRows.length,
      page: pageNum,
      limit: take,
      zones,
      stores: allStores,
      kpis: {
        registered_stores: stores.length,
        total_orders: orders.length,
        canceled,
        incomplete,
        completed,
        new_items: itemsCount,
        avg_order_value: completed > 0 ? Math.round(completedTotalAmt / completed) : 0,
      },
      payment_stats: paymentStats,
      yearly_chart: yearlyChart,
      data: storeRows.slice(skip, skip + take),
    };
  }

  // ==================== 8. EXPENSE REPORT ====================
  @Get('report/expense')
  async expenseReport(
    @Query('module_id') moduleId?: string,
    @Query('zone_id') zoneId?: string,
    @Query('store_id') storeId?: string,
    @Query('customer_id') customerId?: string,
    @Query('type') type?: string,
    @Query('filter') filter?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = {};
    if (type && type !== 'all') where.type = type;
    if (customerId && customerId !== 'all') where.user_id = BigInt(customerId);
    if (search && /^\d+$/.test(search.trim())) where.order_id = BigInt(search.trim());
    const dateRange = this.buildReportDateRange(filter, from, to);
    if (dateRange) where.created_at = dateRange;

    const [rows, orders, users, modules, zones, stores] = await Promise.all([
      this.prisma.expenses.findMany({ where, orderBy: { id: 'desc' } }),
      moduleId || zoneId || storeId
        ? this.prisma.orders.findMany({ select: { id: true, module_id: true, zone_id: true, store_id: true } })
        : [],
      this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
      this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
      this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.stores.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 300 }),
    ]);

    const oMap = new Map(orders.map((o) => [String(o.id), o]));
    const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));

    let allRows = rows
      .filter((r) => {
        if ((moduleId && moduleId !== 'all') || (zoneId && zoneId !== 'all') || (storeId && storeId !== 'all')) {
          const ord = r.order_id ? oMap.get(String(r.order_id)) : null;
          if (!ord) return false;
          if (moduleId && moduleId !== 'all' && String(ord.module_id) !== String(moduleId)) return false;
          if (zoneId && zoneId !== 'all' && String(ord.zone_id) !== String(zoneId)) return false;
          if (storeId && storeId !== 'all' && String(ord.store_id) !== String(storeId)) return false;
        }
        return true;
      })
      .map((r) => ({
        ...r,
        amount: Number(r.amount || 0),
        customer_name: r.user_id ? uMap.get(String(r.user_id)) || null : null,
      }));

    const total = allRows.length;
    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(200, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;

    return {
      total,
      page: pageNum,
      limit: take,
      modules,
      zones,
      stores,
      customers: users.slice(0, 300),
      data: allRows.slice(skip, skip + take),
    };
  }

  // ==================== 9. DISBURSEMENT REPORT ====================
  @Get('report/disbursement')
  async disbursementReport(
    @Query('tab') tab = 'store',
    @Query('zone_id') zoneId?: string,
    @Query('module_id') moduleId?: string,
    @Query('store_id') storeId?: string,
    @Query('deliveryman_id') deliverymanId?: string,
    @Query('payment_method_id') paymentMethodId?: string,
    @Query('status') status?: string,
    @Query('filter') filter?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any =
      tab === 'delivery_man' ? { delivery_man_id: { not: null } } : { store_id: { not: null } };
    if (status && status !== 'all') where.status = status;
    if (storeId && storeId !== 'all' && tab === 'store') where.store_id = BigInt(storeId);
    if (deliverymanId && deliverymanId !== 'all' && tab === 'delivery_man') {
      where.delivery_man_id = BigInt(deliverymanId);
    }
    if (search && /^\d+$/.test(search.trim())) where.disbursement_id = BigInt(search.trim());
    const dateRange = this.buildReportDateRange(filter, from, to);
    if (dateRange) where.created_at = dateRange;

    const [details, zones, modules, stores, deliveryMen, methods, withdrawMethods] = await Promise.all([
      this.prisma.disbursement_details.findMany({ where, orderBy: { id: 'desc' } }),
      this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
      this.prisma.stores.findMany({ select: { id: true, name: true, phone: true, zone_id: true, module_id: true }, orderBy: { name: 'asc' } }),
      this.prisma.delivery_men.findMany({ select: { id: true, f_name: true, l_name: true, phone: true, zone_id: true } }),
      this.prisma.disbursement_withdrawal_methods.findMany(),
      this.prisma.withdrawal_methods.findMany({ select: { id: true, method_name: true } }),
    ]);

    const sMap = new Map(stores.map((s) => [String(s.id), s]));
    const dmMap = new Map(deliveryMen.map((d) => [String(d.id), d]));
    const mMap = new Map(methods.map((m) => [String(m.id), m]));

    let allRows = details
      .filter((d) => {
        if (tab === 'store') {
          const st = d.store_id ? sMap.get(String(d.store_id)) : null;
          if (zoneId && zoneId !== 'all' && (!st || String(st.zone_id) !== String(zoneId))) return false;
          if (moduleId && moduleId !== 'all' && (!st || String(st.module_id) !== String(moduleId))) return false;
        } else {
          const dm = d.delivery_man_id ? dmMap.get(String(d.delivery_man_id)) : null;
          if (zoneId && zoneId !== 'all' && (!dm || String(dm.zone_id) !== String(zoneId))) return false;
        }
        if (paymentMethodId && paymentMethodId !== 'all') {
          const m = mMap.get(String(d.payment_method));
          if (!m || String(m.withdrawal_method_id) !== String(paymentMethodId)) return false;
        }
        return true;
      })
      .map((d) => {
        const st = d.store_id ? sMap.get(String(d.store_id)) : null;
        const dm = d.delivery_man_id ? dmMap.get(String(d.delivery_man_id)) : null;
        const m = mMap.get(String(d.payment_method));
        let fields: Record<string, any> = {};
        if (m?.method_fields) {
          try {
            fields = JSON.parse(m.method_fields);
          } catch {
            fields = {};
          }
        }
        return {
          id: d.id,
          disbursement_id: d.disbursement_id,
          entity_id: tab === 'store' ? d.store_id : d.delivery_man_id,
          entity_name:
            tab === 'store'
              ? st?.name || 'Store'
              : dm
                ? `${dm.f_name || ''} ${dm.l_name || ''}`.trim()
                : 'Deliveryman',
          entity_phone: tab === 'store' ? st?.phone || '' : dm?.phone || '',
          disbursement_amount: Number(d.disbursement_amount || 0),
          method_name: m?.method_name || 'N/A',
          method_fields: fields,
          status: d.status,
          created_at: d.created_at,
        };
      });

    let pending = 0;
    let completed = 0;
    let canceled = 0;
    for (const r of allRows) {
      if (r.status === 'pending') pending += r.disbursement_amount;
      else if (r.status === 'completed') completed += r.disbursement_amount;
      else if (r.status === 'canceled') canceled += r.disbursement_amount;
    }

    const total = allRows.length;
    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(200, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;

    return {
      total,
      page: pageNum,
      limit: take,
      summary: { pending, completed, canceled },
      zones,
      modules,
      stores: stores.slice(0, 300),
      delivery_men: deliveryMen.slice(0, 300),
      payment_methods: withdrawMethods,
      data: allRows.slice(skip, skip + take),
    };
  }

  // ==================== 10. ORDER REPORT ====================
  @Get('report/order')
  async orderReport(
    @Query('module_id') moduleId?: string,
    @Query('zone_id') zoneId?: string,
    @Query('store_id') storeId?: string,
    @Query('customer_id') customerId?: string,
    @Query('filter') filter?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = {};
    if (moduleId && moduleId !== 'all') where.module_id = BigInt(moduleId);
    if (zoneId && zoneId !== 'all') where.zone_id = BigInt(zoneId);
    if (storeId && storeId !== 'all') where.store_id = BigInt(storeId);
    if (customerId && customerId !== 'all') where.user_id = BigInt(customerId);
    if (search && /^\d+$/.test(search.trim())) where.id = BigInt(search.trim());
    const dateRange = this.buildReportDateRange(filter, from, to);
    if (dateRange) where.created_at = dateRange;

    const [orders, stores, users, modules, zones] = await Promise.all([
      this.prisma.orders.findMany({ where, orderBy: { id: 'desc' }, take: 3000 }),
      this.prisma.stores.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true } }),
      this.prisma.modules.findMany({ select: { id: true, module_name: true } }),
      this.prisma.zones.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);

    const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
    const uMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));

    let inProgress = 0;
    let onTheWay = 0;
    let delivered = 0;
    let failed = 0;
    let refunded = 0;
    let canceled = 0;

    const allRows = orders.map((o) => {
      const st = o.order_status || '';
      if (st === 'delivered') delivered++;
      else if (st === 'canceled') canceled++;
      else if (st === 'failed') failed++;
      else if (st === 'refunded') refunded++;
      else if (st === 'picked_up') onTheWay++;
      else inProgress++;

      const itemDisc = Number(o.store_discount_amount || 0);
      const couponDisc = Number(o.coupon_discount_amount || 0);
      const refDisc = Number(o.ref_bonus_amount || 0);
      return {
        id: o.id,
        store_id: o.store_id,
        customer_id: o.user_id,
        store_name: o.store_id ? sMap.get(String(o.store_id)) || 'Store' : 'Store',
        customer_name: o.user_id ? uMap.get(String(o.user_id)) || 'Invalid Customer Data' : 'Invalid Customer Data',
        total_item_amount: Math.max(0, Number(o.order_amount || 0) + itemDisc + couponDisc + refDisc - Number(o.delivery_charge || 0)),
        order_amount: Number(o.order_amount || 0),
        payment_status: o.payment_status,
        item_discount: itemDisc,
        coupon_discount: couponDisc,
        referral_discount: refDisc,
        discounted_amount: itemDisc + couponDisc + refDisc,
        tax: Number(o.total_tax_amount || 0),
        delivery_charge: Number(o.delivery_charge || 0),
        additional_charge: Number(o.additional_charge || 0),
        extra_packaging: Number(o.extra_packaging_amount || 0),
        order_status: st,
        created_at: o.created_at,
      };
    });

    const total = allRows.length;
    const pageNum = Math.max(1, Number(page || 1));
    const take = Math.min(200, Math.max(1, Number(limit || 25)));
    const skip = (pageNum - 1) * take;

    return {
      total,
      page: pageNum,
      limit: take,
      summary: { total, in_progress: inProgress, on_the_way: onTheWay, delivered, failed, refunded, canceled },
      modules,
      zones,
      stores: stores.slice(0, 300),
      customers: users.slice(0, 300),
      data: allRows.slice(skip, skip + take),
    };
  }
}
