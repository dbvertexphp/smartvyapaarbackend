import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AddLanguageDto,
  CreateAutomatedMessageDto,
  CreateCancelReasonDto,
  CreateParcelInstructionDto,
  UpdateCancelReasonDto,
  UpdateExternalConfigDto,
  UpdateSmsConfigDto,
  WithdrawDecisionDto,
} from '../dto/admin-parity.dto';

@Injectable()
export class AdminParityService {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== 1. ORDER CANCEL REASONS (OrderCancelReasonController) ====================
  async listCancelReasons(userType?: string) {
    const where: any = userType && userType !== 'all' ? { user_type: userType } : {};
    const data = await this.prisma.order_cancel_reasons.findMany({ where, orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  async createCancelReason(dto: CreateCancelReasonDto) {
    const now = new Date();
    const created = await this.prisma.order_cancel_reasons.create({
      data: {
        reason: dto.reason.trim(),
        user_type: dto.user_type || 'admin',
        status: 1,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'Order cancel reason added', data: created };
  }

  async updateCancelReason(id: string, dto: UpdateCancelReasonDto) {
    const updated = await this.prisma.order_cancel_reasons.update({
      where: { id: BigInt(id) },
      data: {
        ...(dto.reason !== undefined ? { reason: dto.reason.trim() } : {}),
        ...(dto.user_type !== undefined ? { user_type: dto.user_type } : {}),
        updated_at: new Date(),
      },
    });
    return { message: 'Order cancel reason updated', data: updated };
  }

  async toggleCancelReason(id: string, status: number) {
    const updated = await this.prisma.order_cancel_reasons.update({
      where: { id: BigInt(id) },
      data: { status: Number(status), updated_at: new Date() },
    });
    return { message: 'Status updated', data: updated };
  }

  async deleteCancelReason(id: string) {
    await this.prisma.order_cancel_reasons.delete({ where: { id: BigInt(id) } });
    return { message: 'Order cancel reason deleted' };
  }

  // ==================== 2. LANGUAGES (LanguageController) ====================
  private async getSystemLanguagesArray(): Promise<any[]> {
    const row = await this.prisma.business_settings.findFirst({ where: { key: 'system_language' } });
    if (!row?.value) return [{ id: 1, direction: 'ltr', code: 'en', status: 1, default: true }];
    try {
      const parsed = JSON.parse(row.value);
      return Array.isArray(parsed) && parsed.length ? parsed : [{ id: 1, direction: 'ltr', code: 'en', status: 1, default: true }];
    } catch {
      return [{ id: 1, direction: 'ltr', code: 'en', status: 1, default: true }];
    }
  }

  private async saveSystemLanguagesArray(langs: any[]) {
    const now = new Date();
    const val = JSON.stringify(langs);
    const existing = await this.prisma.business_settings.findFirst({ where: { key: 'system_language' } });
    if (existing) {
      await this.prisma.business_settings.update({ where: { id: existing.id }, data: { value: val, updated_at: now } });
    } else {
      await this.prisma.business_settings.create({ data: { key: 'system_language', value: val, created_at: now, updated_at: now } });
    }
    // Keep legacy `language` array in sync
    const codes = JSON.stringify(langs.map((l) => l.code));
    const legacy = await this.prisma.business_settings.findFirst({ where: { key: 'language' } });
    if (legacy) {
      await this.prisma.business_settings.update({ where: { id: legacy.id }, data: { value: codes, updated_at: now } });
    }
  }

  async listLanguages() {
    const data = await this.getSystemLanguagesArray();
    return { total: data.length, data };
  }

  async addLanguage(dto: AddLanguageDto) {
    const langs = await this.getSystemLanguagesArray();
    const code = dto.code.trim().toLowerCase();
    if (langs.some((l) => l.code === code)) throw new BadRequestException(`Language "${code}" already exists`);
    const nextId = langs.reduce((m, l) => Math.max(m, Number(l.id || 0)), 0) + 1;
    langs.push({ id: nextId, direction: dto.direction || 'ltr', code, status: 1, default: false });
    await this.saveSystemLanguagesArray(langs);
    return { message: 'Language added', data: langs };
  }

  async toggleLanguageStatus(code: string, status: number) {
    const langs = await this.getSystemLanguagesArray();
    const target = langs.find((l) => l.code === code);
    if (!target) throw new NotFoundException('Language not found');
    if (target.default && status === 0) throw new BadRequestException('Cannot disable default language');
    target.status = Number(status);
    await this.saveSystemLanguagesArray(langs);
    return { message: 'Language status updated', data: langs };
  }

  async setDefaultLanguage(code: string) {
    const langs = await this.getSystemLanguagesArray();
    if (!langs.some((l) => l.code === code)) throw new NotFoundException('Language not found');
    for (const l of langs) {
      l.default = l.code === code;
      if (l.default) l.status = 1;
    }
    await this.saveSystemLanguagesArray(langs);
    return { message: 'Default language updated', data: langs };
  }

  async deleteLanguage(code: string) {
    const langs = await this.getSystemLanguagesArray();
    const target = langs.find((l) => l.code === code);
    if (!target) throw new NotFoundException('Language not found');
    if (target.default || code === 'en') throw new BadRequestException('Cannot delete default or English language');
    const next = langs.filter((l) => l.code !== code);
    await this.saveSystemLanguagesArray(next);
    return { message: 'Language deleted', data: next };
  }

  // ==================== 3. SMS MODULE (SMSModuleController) ====================
  async listSmsConfigs() {
    const gateways = ['twilio', 'nexmo', '2factor', 'msg91', 'alphanet_sms'];
    const rows = await this.prisma.addon_settings.findMany({
      where: { settings_type: 'sms_config' },
      orderBy: { key_name: 'asc' },
    });
    const map = new Map(rows.map((r) => [r.key_name || '', r]));
    const data = gateways.map((gw) => {
      const r = map.get(gw);
      let values: any = {};
      try {
        values = r?.live_values ? JSON.parse(r.live_values) : {};
      } catch {
        values = {};
      }
      return {
        gateway: gw,
        is_active: r ? Number(r.is_active) : 0,
        mode: r?.mode || 'live',
        values,
      };
    });
    return { total: data.length, data };
  }

  async updateSmsConfig(dto: UpdateSmsConfigDto) {
    const now = new Date();
    const payload = JSON.stringify({ ...(dto.values || {}), gateway: dto.gateway, mode: 'live', status: dto.status });
    const existing = await this.prisma.addon_settings.findFirst({
      where: { key_name: dto.gateway, settings_type: 'sms_config' },
    });
    if (existing) {
      await this.prisma.addon_settings.update({
        where: { id: existing.id },
        data: { live_values: payload, test_values: payload, is_active: Number(dto.status), updated_at: now },
      });
    } else {
      await this.prisma.addon_settings.create({
        data: {
          id: randomUUID(),
          key_name: dto.gateway,
          settings_type: 'sms_config',
          live_values: payload,
          test_values: payload,
          mode: 'live',
          is_active: Number(dto.status),
          created_at: now,
          updated_at: now,
        },
      });
    }
    return { message: `SMS gateway "${dto.gateway}" updated` };
  }

  // ==================== 4. EXTERNAL CONFIGURATION (ExternalConfigurationController) ====================
  async getExternalConfig() {
    const rows = await this.prisma.external_configurations.findMany();
    const data: Record<string, string> = {};
    for (const r of rows) data[r.key] = r.value || '';
    return { data };
  }

  async saveExternalConfig(dto: UpdateExternalConfigDto) {
    const now = new Date();
    for (const [key, value] of Object.entries(dto || {})) {
      if (value === undefined) continue;
      const existing = await this.prisma.external_configurations.findFirst({ where: { key } });
      if (existing) {
        await this.prisma.external_configurations.update({
          where: { id: existing.id },
          data: { value: String(value), updated_at: now },
        });
      } else {
        await this.prisma.external_configurations.create({
          data: { key, value: String(value), created_at: now, updated_at: now },
        });
      }
    }
    return { message: 'External configuration saved' };
  }

  // ==================== 5. PARCEL ORDERS & DELIVERY INSTRUCTIONS (ParcelController) ====================
  async listParcelOrders(status = 'all', search?: string, zoneId?: string, page = 1, limit = 20) {
    const take = Math.min(limit || 20, 100);
    const skip = (Math.max(page || 1, 1) - 1) * take;
    const where: any = { order_type: 'parcel' };
    if (status && status !== 'all') {
      if (status === 'scheduled') where.scheduled = 1;
      else if (status === 'processing') where.order_status = { in: ['confirmed', 'processing'] };
      else if (status === 'item_on_the_way') where.order_status = { in: ['handover', 'picked_up'] };
      else if (status === 'offline') where.payment_method = 'offline_payment';
      else where.order_status = status;
    }
    if (zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId)) where.zone_id = BigInt(zoneId);
    if (search && /^\d+$/.test(search.trim())) where.id = BigInt(search.trim());

    const [total, orders] = await Promise.all([
      this.prisma.orders.count({ where }),
      this.prisma.orders.findMany({ where, take, skip, orderBy: { id: 'desc' } }),
    ]);

    const userIds = [...new Set(orders.map((o) => o.user_id).filter(Boolean))] as bigint[];
    const users = userIds.length
      ? await this.prisma.users.findMany({
          where: { id: { in: userIds } },
          select: { id: true, f_name: true, l_name: true, phone: true },
        })
      : [];
    const uMap = new Map(users.map((u) => [String(u.id), u]));

    return {
      total,
      page,
      limit: take,
      data: orders.map((o) => {
        const u = o.user_id ? uMap.get(String(o.user_id)) : null;
        return {
          ...o,
          order_amount: Number(o.order_amount || 0),
          customer_name: u ? `${u.f_name || ''} ${u.l_name || ''}`.trim() : 'Customer',
          customer_phone: u?.phone || '-',
        };
      }),
    };
  }

  async listParcelInstructions() {
    const data = await this.prisma.parcel_delivery_instructions.findMany({ orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  async createParcelInstruction(dto: CreateParcelInstructionDto) {
    const now = new Date();
    const created = await this.prisma.parcel_delivery_instructions.create({
      data: { instruction: dto.instruction.trim(), status: 1, created_at: now, updated_at: now },
    });
    return { message: 'Parcel instruction added', data: created };
  }

  async toggleParcelInstruction(id: string, status: number) {
    const updated = await this.prisma.parcel_delivery_instructions.update({
      where: { id: BigInt(id) },
      data: { status: Number(status), updated_at: new Date() },
    });
    return { message: 'Status updated', data: updated };
  }

  async deleteParcelInstruction(id: string) {
    await this.prisma.parcel_delivery_instructions.delete({ where: { id: BigInt(id) } });
    return { message: 'Parcel instruction deleted' };
  }

  // ==================== 6. DISBURSEMENTS & WITHDRAW APPROVALS ====================
  async generateStoreDisbursement() {
    const now = new Date();
    const wallets = await this.prisma.store_wallets.findMany();
    const eligible = wallets.filter(
      (w) => Number(w.total_earning || 0) - Number(w.total_withdrawn || 0) - Number(w.pending_withdraw || 0) > 0,
    );
    if (!eligible.length) return { message: 'No eligible stores with withdrawable balance', created: false };

    const stores = await this.prisma.stores.findMany({ select: { id: true, vendor_id: true } });
    const vToStore = new Map(stores.map((s) => [String(s.vendor_id), s.id]));
    const defaultMethod = await this.prisma.withdrawal_methods.findFirst({ orderBy: { id: 'asc' } });
    const methodId = defaultMethod?.id ?? BigInt(1);

    let totalAmount = 0;
    const itemsToCreate: Array<{ store_id: bigint; amount: number }> = [];
    for (const w of eligible) {
      const sid = vToStore.get(String(w.vendor_id));
      const amt = Math.round((Number(w.total_earning || 0) - Number(w.total_withdrawn || 0) - Number(w.pending_withdraw || 0)) * 100) / 100;
      if (sid && amt > 0) {
        totalAmount += amt;
        itemsToCreate.push({ store_id: sid, amount: amt });
      }
    }
    if (!itemsToCreate.length) return { message: 'No eligible stores found', created: false };

    const disb = await this.prisma.disbursements.create({
      data: {
        title: `Store Disbursement #${Date.now().toString().slice(-6)}`,
        description: `Auto-generated for ${itemsToCreate.length} stores`,
        total_amount: Math.round(totalAmount * 100) / 100,
        status: 'pending',
        created_for: 'store',
        created_at: now,
        updated_at: now,
      },
    });
    for (const it of itemsToCreate) {
      await this.prisma.disbursement_details.create({
        data: {
          disbursement_id: disb.id,
          store_id: it.store_id,
          disbursement_amount: it.amount,
          payment_method: methodId,
          status: 'pending',
          created_at: now,
          updated_at: now,
        },
      });
    }
    return { message: `Store disbursement generated for ${itemsToCreate.length} stores`, created: true, disbursement: disb };
  }

  async generateDmDisbursement() {
    const now = new Date();
    const wallets = await this.prisma.delivery_man_wallets.findMany();
    const eligible = wallets.filter(
      (w) => Number(w.total_earning || 0) - Number(w.total_withdrawn || 0) - Number(w.pending_withdraw || 0) > 0,
    );
    if (!eligible.length) return { message: 'No eligible deliverymen with withdrawable balance', created: false };

    const defaultMethod = await this.prisma.withdrawal_methods.findFirst({ orderBy: { id: 'asc' } });
    const methodId = defaultMethod?.id ?? BigInt(1);

    let totalAmount = 0;
    const itemsToCreate: Array<{ delivery_man_id: bigint; amount: number }> = [];
    for (const w of eligible) {
      const amt = Math.round((Number(w.total_earning || 0) - Number(w.total_withdrawn || 0) - Number(w.pending_withdraw || 0)) * 100) / 100;
      if (amt > 0) {
        totalAmount += amt;
        itemsToCreate.push({ delivery_man_id: w.delivery_man_id, amount: amt });
      }
    }

    const disb = await this.prisma.disbursements.create({
      data: {
        title: `Deliveryman Disbursement #${Date.now().toString().slice(-6)}`,
        description: `Auto-generated for ${itemsToCreate.length} deliverymen`,
        total_amount: Math.round(totalAmount * 100) / 100,
        status: 'pending',
        created_for: 'delivery_man',
        created_at: now,
        updated_at: now,
      },
    });
    for (const it of itemsToCreate) {
      await this.prisma.disbursement_details.create({
        data: {
          disbursement_id: disb.id,
          delivery_man_id: it.delivery_man_id,
          disbursement_amount: it.amount,
          payment_method: methodId,
          status: 'pending',
          created_at: now,
          updated_at: now,
        },
      });
    }
    return { message: `Deliveryman disbursement generated for ${itemsToCreate.length} deliverymen`, created: true, disbursement: disb };
  }

  async updateDisbursementStatus(id: string, status: string) {
    const now = new Date();
    const disbId = BigInt(id);
    const updated = await this.prisma.disbursements.update({
      where: { id: disbId },
      data: { status, updated_at: now },
    });
    await this.prisma.disbursement_details.updateMany({
      where: { disbursement_id: disbId },
      data: { status, updated_at: now },
    });
    return { message: `Disbursement marked as ${status}`, data: updated };
  }

  async decideWithdrawRequest(id: string, dto: WithdrawDecisionDto) {
    const now = new Date();
    const reqId = BigInt(id);
    const existing = await this.prisma.withdraw_requests.findUnique({ where: { id: reqId } });
    if (!existing) throw new NotFoundException('Withdraw request not found');

    const updated = await this.prisma.withdraw_requests.update({
      where: { id: reqId },
      data: {
        approved: dto.approved,
        transaction_note: dto.transaction_note || null,
        updated_at: now,
      },
    });

    if (existing.vendor_id && existing.approved === 0) {
      const wallet = await this.prisma.store_wallets.findFirst({ where: { vendor_id: existing.vendor_id } });
      if (wallet) {
        const amt = Number(existing.amount || 0);
        if (dto.approved === 1) {
          await this.prisma.store_wallets.update({
            where: { id: wallet.id },
            data: {
              total_withdrawn: Number(wallet.total_withdrawn || 0) + amt,
              pending_withdraw: Math.max(0, Number(wallet.pending_withdraw || 0) - amt),
              updated_at: now,
            },
          });
        } else if (dto.approved === 2) {
          await this.prisma.store_wallets.update({
            where: { id: wallet.id },
            data: {
              pending_withdraw: Math.max(0, Number(wallet.pending_withdraw || 0) - amt),
              updated_at: now,
            },
          });
        }
      }
    }

    return { message: dto.approved === 1 ? 'Withdraw request approved' : 'Withdraw request denied', data: updated };
  }

  // ==================== 7. AUTOMATED MESSAGES (AutomatedMessageController) ====================
  async listAutomatedMessages() {
    const data = await this.prisma.automated_messages.findMany({ orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  async createAutomatedMessage(dto: CreateAutomatedMessageDto) {
    const now = new Date();
    const created = await this.prisma.automated_messages.create({
      data: { message: dto.message.trim(), status: 1, created_at: now, updated_at: now },
    });
    return { message: 'Automated message created', data: created };
  }

  async toggleAutomatedMessage(id: string, status: number) {
    const updated = await this.prisma.automated_messages.update({
      where: { id: BigInt(id) },
      data: { status: Number(status), updated_at: new Date() },
    });
    return { message: 'Status updated', data: updated };
  }

  async deleteAutomatedMessage(id: string) {
    await this.prisma.automated_messages.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // ==================== 8. DATABASE CLEAN & SYSTEM TOOLS (DatabaseSettingController) ====================
  async getCleanableTables() {
    const allowed = [
      'banners', 'campaigns', 'item_campaigns', 'coupons', 'notifications',
      'reviews', 'd_m_reviews', 'wishlists', 'contacts', 'newsletters',
      'expenses', 'account_transactions', 'withdraw_requests', 'advertisements',
      'flash_sales', 'cash_backs', 'wallet_transactions', 'loyalty_point_transactions',
    ];
    const counts: Array<{ table: string; rows: number }> = [];
    for (const tbl of allowed) {
      try {
        const res = await this.prisma.$queryRawUnsafe<Array<{ cnt: bigint }>>(`SELECT COUNT(*)::bigint AS cnt FROM "${tbl}"`);
        counts.push({ table: tbl, rows: Number(res[0]?.cnt ?? 0) });
      } catch {
        counts.push({ table: tbl, rows: 0 });
      }
    }
    return { total: counts.length, data: counts };
  }

  async cleanSelectedTables(tables: string[]) {
    const safeWhitelist = new Set([
      'banners', 'campaigns', 'item_campaigns', 'coupons', 'notifications',
      'reviews', 'd_m_reviews', 'wishlists', 'contacts', 'newsletters',
      'expenses', 'account_transactions', 'withdraw_requests', 'advertisements',
      'flash_sales', 'cash_backs', 'wallet_transactions', 'loyalty_point_transactions',
    ]);
    const cleaned: string[] = [];
    for (const t of tables || []) {
      if (!safeWhitelist.has(t)) continue;
      await this.prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
      cleaned.push(t);
    }
    return { message: `Cleaned ${cleaned.length} table(s)`, cleaned };
  }
}
