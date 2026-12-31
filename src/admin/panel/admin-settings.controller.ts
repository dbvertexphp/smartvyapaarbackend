import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';
import * as fs from 'fs';
import * as path from 'path';

@Controller('admin/business-settings')
@UseGuards(AuthGuard)
export class AdminSettingsController {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== 1. ZONE SETUP ====================
  @Get('zones')
  async zonesList(@Query('search') search?: string) {
    const where: any = {};
    if (search) where.name = { contains: search, mode: 'insensitive' };
    const [zones, stores, dms, coordRows] = await Promise.all([
      this.prisma.zones.findMany({
        where,
        select: {
          id: true,
          name: true,
          display_name: true,
          status: true,
          cash_on_delivery: true,
          digital_payment: true,
          offline_payment: true,
          created_at: true,
        },
        orderBy: { id: 'desc' },
      }),
      this.prisma.stores.findMany({ select: { zone_id: true } }),
      this.prisma.delivery_men.findMany({ select: { zone_id: true } }),
      this.prisma.$queryRawUnsafe<Array<{ id: bigint; coords: string }>>(`SELECT id, coordinates::text AS coords FROM zones`),
    ]);
    const cMap = new Map<string, Array<{ lat: number; lng: number }>>();
    for (const r of coordRows) {
      const pts: Array<{ lat: number; lng: number }> = [];
      const regex = /\(([-\d.]+),([-\d.]+)\)/g;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(r.coords || '')) !== null) {
        const lng = parseFloat(m[1]);
        const lat = parseFloat(m[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push({ lat, lng });
      }
      cMap.set(String(r.id), pts);
    }
    const sMap = new Map<string, number>();
    for (const s of stores) if (s.zone_id) sMap.set(String(s.zone_id), (sMap.get(String(s.zone_id)) || 0) + 1);
    const dMap = new Map<string, number>();
    for (const d of dms) if (d.zone_id) dMap.set(String(d.zone_id), (dMap.get(String(d.zone_id)) || 0) + 1);

    const data = zones.map((z) => ({
      ...z,
      polygon: cMap.get(String(z.id)) || [],
      vendors_count: sMap.get(String(z.id)) || 0,
      deliverymen_count: dMap.get(String(z.id)) || 0,
    }));
    return { total: data.length, data };
  }

  @Put('zones/:id/toggle')
  async toggleZone(@Param('id') id: string, @Body() b: { field: string; value: number }) {
    const allowed = ['status', 'digital_payment', 'cash_on_delivery', 'offline_payment'];
    if (!allowed.includes(b.field)) throw new BadRequestException('Invalid field');
    await this.prisma.zones.update({
      where: { id: BigInt(id) },
      data: { [b.field]: Number(b.value), updated_at: new Date() } as any,
    });
    return { message: 'Zone updated' };
  }

  @Post('zones')
  async createZone(@Body() b: { name: string; display_name?: string; coordinates: Array<{ lat: number; lng: number }> }) {
    const name = String(b.name || '').trim();
    if (!name) throw new BadRequestException('Business Zone name is required');
    const coords = Array.isArray(b.coordinates) ? b.coordinates : [];
    if (coords.length < 3) {
      throw new BadRequestException('Please draw a zone polygon on the map (minimum 3 points required)');
    }
    const displayName = String(b.display_name || name).trim();
    const polyStr = `(${coords.map((c) => `(${Number(c.lng)},${Number(c.lat)})`).join(',')})`;
    const now = new Date();
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO zones (name, display_name, coordinates, status, cash_on_delivery, digital_payment, offline_payment, created_at, updated_at)
       VALUES ($1, $2, $3::polygon, 1, 1, 1, 1, $4, $4)`,
      name,
      displayName,
      polyStr,
      now,
    );
    return { message: 'Business zone created successfully!' };
  }

  @Delete('zones/:id')
  async deleteZone(@Param('id') id: string) {
    await this.prisma.zones.delete({ where: { id: BigInt(id) } });
    return { message: 'Zone deleted' };
  }

  // ==================== 2. BUSINESS MODULE LIST ====================
  @Get('modules')
  async modulesList(@Query('search') search?: string, @Query('type') type?: string) {
    const where: any = {};
    if (search) where.module_name = { contains: search, mode: 'insensitive' };
    if (type && type !== 'all') where.module_type = type;
    const [modules, stores] = await Promise.all([
      this.prisma.modules.findMany({ where, orderBy: { id: 'desc' } }),
      this.prisma.stores.findMany({ select: { module_id: true } }),
    ]);
    const sMap = new Map<string, number>();
    for (const s of stores) sMap.set(String(s.module_id), (sMap.get(String(s.module_id)) || 0) + 1);
    const data = modules.map((m) => ({
      ...m,
      total_vendors: sMap.get(String(m.id)) || 0,
    }));
    return { total: data.length, data };
  }

  @Put('modules/:id/status')
  async toggleModule(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.modules.update({
      where: { id: BigInt(id) },
      data: { status: Number(status), updated_at: new Date() },
    });
    return { message: 'Module status updated' };
  }

  // ==================== 3. SUBSCRIPTION PACKAGES ====================
  @Get('subscription/packages')
  async subPackages(@Query('search') search?: string) {
    const where: any = {};
    if (search) where.package_name = { contains: search, mode: 'insensitive' };
    const [pkgs, txns, subs] = await Promise.all([
      this.prisma.subscription_packages.findMany({ where, orderBy: { id: 'desc' } }),
      this.prisma.subscription_transactions.findMany({ select: { package_id: true, paid_amount: true } }),
      this.prisma.store_subscriptions.findMany({ where: { status: 1 }, select: { package_id: true } }),
    ]);
    const earnMap = new Map<string, number>();
    for (const t of txns) earnMap.set(String(t.package_id), (earnMap.get(String(t.package_id)) || 0) + Number(t.paid_amount || 0));
    const subMap = new Map<string, number>();
    for (const s of subs) subMap.set(String(s.package_id), (subMap.get(String(s.package_id)) || 0) + 1);

    const data = pkgs.map((p) => ({
      ...p,
      total_earning: earnMap.get(String(p.id)) || 0,
      current_subscriber: subMap.get(String(p.id)) || 0,
    }));
    return { total: data.length, data };
  }

  @Post('subscription/packages')
  async createSubPackage(@Body() b: any) {
    if (!b.package_name) throw new BadRequestException('Package name required');
    const created = await this.prisma.subscription_packages.create({
      data: {
        package_name: String(b.package_name).trim(),
        price: Number(b.price || 0),
        validity: Number(b.validity || 30),
        max_order: String(b.max_order || 'unlimited'),
        max_product: String(b.max_product || 'unlimited'),
        pos: b.pos ? 1 : 0,
        mobile_app: b.mobile_app ? 1 : 0,
        chat: b.chat ? 1 : 0,
        review: b.review ? 1 : 0,
        self_delivery: b.self_delivery ? 1 : 0,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Package created', data: created };
  }

  @Put('subscription/packages/:id/status')
  async toggleSubPackage(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.subscription_packages.update({
      where: { id: BigInt(id) },
      data: { status: Number(status), updated_at: new Date() },
    });
    return { message: 'Status updated' };
  }

  // ==================== 4. SUBSCRIBER LIST ====================
  @Get('subscription/subscribers')
  async subSubscribers(@Query('zone_id') zoneId?: string, @Query('status') status = 'all', @Query('search') search?: string) {
    const [subs, stores, pkgs, txns, zones] = await Promise.all([
      this.prisma.store_subscriptions.findMany({ orderBy: { id: 'desc' } }),
      this.prisma.stores.findMany({ select: { id: true, name: true, logo: true, zone_id: true } }),
      this.prisma.subscription_packages.findMany({ select: { id: true, package_name: true, price: true } }),
      this.prisma.subscription_transactions.findMany({ select: { paid_amount: true, created_at: true } }),
      this.prisma.zones.findMany({ select: { id: true, name: true } }),
    ]);
    const sMap = new Map(stores.map((s) => [String(s.id), s]));
    const pMap = new Map(pkgs.map((p) => [String(p.id), p]));

    const now = new Date();
    const soon = new Date(now.getTime() + 7 * 86400_000);
    let activeCount = 0;
    let expiredCount = 0;
    let expiringSoon = 0;

    let data = subs.map((sub) => {
      const st = sMap.get(String(sub.store_id));
      const pk = pMap.get(String(sub.package_id));
      const isExpired = sub.expiry_date < now || sub.status === 0;
      if (isExpired) expiredCount++;
      else {
        activeCount++;
        if (sub.expiry_date <= soon) expiringSoon++;
      }
      return {
        ...sub,
        store_name: st?.name || 'Store',
        store_logo: st?.logo || null,
        zone_id: st?.zone_id || null,
        package_name: pk?.package_name || 'Package',
        package_price: pk?.price || 0,
        is_expired: isExpired,
      };
    });

    if (zoneId && zoneId !== 'all') data = data.filter((d) => String(d.zone_id) === String(zoneId));
    if (status === 'active') data = data.filter((d) => !d.is_expired);
    if (status === 'expired') data = data.filter((d) => d.is_expired);
    if (search) {
      const q = search.toLowerCase();
      data = data.filter((d) => d.store_name.toLowerCase().includes(q) || d.package_name.toLowerCase().includes(q));
    }

    const totalEarning = txns.reduce((a, t) => a + Number(t.paid_amount || 0), 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const earnedThisMonth = txns
      .filter((t) => t.created_at && new Date(t.created_at) >= monthStart)
      .reduce((a, t) => a + Number(t.paid_amount || 0), 0);

    return {
      total: data.length,
      kpis: {
        total_subscribed: subs.length,
        active: activeCount,
        expired: expiredCount,
        expiring_soon: expiringSoon,
        total_transactions: txns.length,
        total_earning: totalEarning,
        earned_this_month: earnedThisMonth,
      },
      zones,
      data,
    };
  }

  // ==================== 5. SOCIAL MEDIA ====================
  @Get('social-media')
  async socialMediaList() {
    const rows = await this.prisma.social_media.findMany({ orderBy: { id: 'desc' } });
    return { total: rows.length, data: rows };
  }

  @Post('social-media')
  async createSocialMedia(@Body() b: { name: string; link: string }) {
    if (!b.name || !b.link) throw new BadRequestException('Name and link are required');
    const created = await this.prisma.social_media.create({
      data: { name: b.name, link: b.link, status: 1, created_at: new Date(), updated_at: new Date() },
    });
    return { message: 'Social media added', data: created };
  }

  @Put('social-media/:id/status')
  async toggleSocialMedia(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.social_media.update({
      where: { id: BigInt(id) },
      data: { status: Number(status), updated_at: new Date() },
    });
    return { message: 'Updated' };
  }

  @Delete('social-media/:id')
  async deleteSocialMedia(@Param('id') id: string) {
    await this.prisma.social_media.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // ==================== 6. DATA SETTINGS (LANDING & BUSINESS PAGES) ====================
  @Get('data-settings')
  async getDataSettings(@Query('type') type?: string) {
    const where: any = type ? { type } : {};
    const rows = await this.prisma.data_settings.findMany({ where });
    return { total: rows.length, data: rows };
  }

  @Post('data-settings/bulk')
  async saveDataSettings(@Body() body: { type?: string; items: Record<string, string> }) {
    const now = new Date();
    const type = body.type || 'admin_landing_page';
    for (const [key, value] of Object.entries(body.items || {})) {
      const existing = await this.prisma.data_settings.findFirst({ where: { key } });
      if (existing) {
        await this.prisma.data_settings.update({ where: { id: existing.id }, data: { value: String(value ?? ''), updated_at: now } });
      } else {
        await this.prisma.data_settings.create({ data: { key, value: String(value ?? ''), type, created_at: now, updated_at: now } });
      }
    }
    return { message: 'Settings saved successfully' };
  }

  // ==================== 7. OFFLINE PAYMENT METHODS ====================
  @Get('offline-payment-methods')
  async offlinePayments(@Query('status') status = 'all', @Query('search') search?: string) {
    const where: any = {};
    if (status === 'active') where.status = 1;
    if (status === 'inactive') where.status = 0;
    if (search) where.method_name = { contains: search, mode: 'insensitive' };
    const rows = await this.prisma.offline_payment_methods.findMany({ where, orderBy: { id: 'desc' } });
    return { total: rows.length, data: rows };
  }

  // ==================== 8. NOTIFICATION CHANNELS ====================
  @Get('notification-settings')
  async notificationSettings(@Query('user_type') userType = 'admin') {
    const rows = await this.prisma.notification_settings.findMany({
      where: { type: userType },
      orderBy: { id: 'asc' },
    });
    return { total: rows.length, data: rows };
  }

  @Put('notification-settings/:id')
  async updateNotificationSetting(@Param('id') id: string, @Body() b: { field: string; value: string }) {
    const allowed = ['push_notification_status', 'mail_status', 'sms_status'];
    if (!allowed.includes(b.field)) throw new BadRequestException('Invalid field');
    await this.prisma.notification_settings.update({
      where: { id: BigInt(id) },
      data: { [b.field]: b.value, updated_at: new Date() } as any,
    });
    return { message: 'Notification channel updated' };
  }

  // ==================== 9. CLEAN DATABASE (LIVE TABLE COUNTS) ====================
  @Get('db-tables')
  async dbTables() {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ relname: string; n_live_tup: bigint }>>(
      `SELECT relname, n_live_tup FROM pg_stat_user_tables WHERE schemaname = 'public' ORDER BY relname ASC`,
    );
    const data = rows.map((r) => ({
      name: r.relname.charAt(0).toUpperCase() + r.relname.slice(1),
      table: r.relname,
      count: Number(r.n_live_tup || 0),
    }));
    return { total: data.length, data };
  }

  // ==================== 10. EMAIL TEMPLATES ====================
  @Get('email-templates')
  async getEmailTemplates(@Query('type') type = 'admin') {
    const rows = await this.prisma.email_templates.findMany({
      where: { type },
      orderBy: { id: 'asc' },
    });
    return { total: rows.length, data: rows };
  }

  @Put('email-templates/:id')
  async updateEmailTemplate(@Param('id') id: string, @Body() b: any) {
    const payload = {
      title: b.title ?? undefined,
      body: b.body ?? undefined,
      button_name: b.button_name ?? undefined,
      button_url: b.button_url ?? undefined,
      footer_text: b.footer_text ?? undefined,
      copyright_text: b.copyright_text ?? undefined,
      privacy: b.privacy ? 1 : 0,
      refund: b.refund ? 1 : 0,
      cancelation: b.cancelation ? 1 : 0,
      contact: b.contact ? 1 : 0,
      facebook: b.facebook ? 1 : 0,
      instagram: b.instagram ? 1 : 0,
      twitter: b.twitter ? 1 : 0,
      linkedin: b.linkedin ? 1 : 0,
      pinterest: b.pinterest ? 1 : 0,
      status: b.status ? 1 : 0,
      updated_at: new Date(),
    };
    const updated =
      id !== 'new'
        ? await this.prisma.email_templates.update({ where: { id: BigInt(id) }, data: payload })
        : await this.prisma.email_templates.create({
            data: { ...payload, type: b.type || 'admin', email_type: b.email_type || 'new_advertisement', created_at: new Date() },
          });
    return { message: 'Email template updated', data: updated };
  }

  // ==================== 11. GALLERY / FILE MANAGER ====================
  @Get('file-manager')
  async fileManager(@Query('folder') folder = '') {
    const baseDir = 'D:\\dentist\\html_latest_2026-12-29\\html\\storage\\app\\public';
    const clean = String(folder || '').replace(/[^a-zA-Z0-9_\-/]/g, '').replace(/\.\./g, '');
    const targetDir = clean ? path.join(baseDir, clean) : baseDir;
    if (!fs.existsSync(targetDir)) {
      return { folder: clean || 'Public', folders: [], files: [], total: 0 };
    }
    const entries = fs.readdirSync(targetDir, { withFileTypes: true });
    const folders = entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => ({
        name: e.name.charAt(0).toUpperCase() + e.name.slice(1),
        path: clean ? `${clean}/${e.name}` : e.name,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const imgExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
    const files = entries
      .filter((e) => e.isFile() && imgExts.has(path.extname(e.name).toLowerCase()))
      .map((e) => ({
        name: e.name,
        path: clean ? `${clean}/${e.name}` : e.name,
        url: `http://localhost:5000/storage/${clean ? `${clean}/${e.name}` : e.name}`,
      }))
      .slice(0, 120);

    return {
      folder: clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Public',
      current_path: clean,
      folders,
      files,
      total: folders.length + files.length,
    };
  }

  // ==================== 12. ORDER CANCEL & REFUND REASONS ====================
  @Get('cancel-reasons')
  async cancelReasons(@Query('user_type') userType = 'all') {
    const where: any = userType && userType !== 'all' ? { user_type: userType } : {};
    const rows = await this.prisma.order_cancel_reasons.findMany({ where, orderBy: { id: 'desc' } });
    return { total: rows.length, data: rows };
  }

  @Post('cancel-reasons')
  async createCancelReason(@Body() b: { reason: string; user_type: string }) {
    if (!b.reason) throw new BadRequestException('Reason required');
    const created = await this.prisma.order_cancel_reasons.create({
      data: { reason: b.reason, user_type: b.user_type || 'customer', status: 1, created_at: new Date(), updated_at: new Date() },
    });
    return { message: 'Cancel reason added', data: created };
  }

  @Put('cancel-reasons/:id/status')
  async toggleCancelReason(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.order_cancel_reasons.update({ where: { id: BigInt(id) }, data: { status: Number(status), updated_at: new Date() } });
    return { message: 'Updated' };
  }

  @Delete('cancel-reasons/:id')
  async deleteCancelReason(@Param('id') id: string) {
    await this.prisma.order_cancel_reasons.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  @Get('refund-reasons')
  async refundReasons() {
    const rows = await this.prisma.refund_reasons.findMany({ orderBy: { id: 'desc' } });
    return { total: rows.length, data: rows };
  }

  @Post('refund-reasons')
  async createRefundReason(@Body() b: { reason: string }) {
    if (!b.reason) throw new BadRequestException('Reason required');
    const created = await this.prisma.refund_reasons.create({
      data: { reason: b.reason, status: 1, created_at: new Date(), updated_at: new Date() },
    });
    return { message: 'Refund reason added', data: created };
  }

  @Put('refund-reasons/:id/status')
  async toggleRefundReason(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.refund_reasons.update({ where: { id: BigInt(id) }, data: { status: Number(status), updated_at: new Date() } });
    return { message: 'Updated' };
  }

  @Delete('refund-reasons/:id')
  async deleteRefundReason(@Param('id') id: string) {
    await this.prisma.refund_reasons.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // ==================== 13. AUTOMATED MESSAGES ====================
  @Get('automated-messages')
  async automatedMessages(@Query('search') search?: string) {
    const where: any = search ? { message: { contains: search, mode: 'insensitive' } } : {};
    const rows = await this.prisma.automated_messages.findMany({ where, orderBy: { id: 'asc' } });
    return { total: rows.length, data: rows };
  }

  @Post('automated-messages')
  async createAutomatedMessage(@Body() b: { message: string }) {
    if (!b.message) throw new BadRequestException('Message required');
    const created = await this.prisma.automated_messages.create({
      data: { message: b.message, status: 1, created_at: new Date(), updated_at: new Date() },
    });
    return { message: 'Automated message added', data: created };
  }

  @Put('automated-messages/:id/status')
  async toggleAutomatedMessage(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.automated_messages.update({ where: { id: BigInt(id) }, data: { status: Number(status), updated_at: new Date() } });
    return { message: 'Updated' };
  }

  @Delete('automated-messages/:id')
  async deleteAutomatedMessage(@Param('id') id: string) {
    await this.prisma.automated_messages.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }
}
