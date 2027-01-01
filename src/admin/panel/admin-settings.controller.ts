import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { AuthGuard } from '../../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const businessStorage = diskStorage({
  destination: (_req, _file, cb) => {
    const dir = './uploads/business';
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.png');
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});

const landingStorage = diskStorage({
  destination: (_req, _file, cb) => {
    const dir = './uploads/landing';
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.png');
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});

@Controller('admin/business-settings')
@UseGuards(AuthGuard)
export class AdminSettingsController {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== 1. ZONE SETUP ====================
  private async getConfiguredLanguages(): Promise<string[]> {
    const setting = await this.prisma.business_settings.findFirst({ where: { key: 'language' } });
    if (!setting?.value) return ['en'];
    try {
      const parsed = JSON.parse(setting.value);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((v) => String(v)).filter(Boolean);
      }
    } catch {
      // ignore
    }
    return ['en'];
  }

  private parsePgPolygon(coordsText?: string | null): Array<{ lat: number; lng: number }> {
    const pts: Array<{ lat: number; lng: number }> = [];
    const regex = /\(([-\d.]+),([-\d.]+)\)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(coordsText || '')) !== null) {
      const lng = parseFloat(m[1]);
      const lat = parseFloat(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push({ lat, lng });
    }
    return pts;
  }

  private async syncZoneTranslations(zoneId: bigint, translations?: Record<string, { name?: string; display_name?: string }>) {
    if (!translations || typeof translations !== 'object') return;
    for (const [locale, obj] of Object.entries(translations)) {
      if (!locale || locale === 'default' || !obj) continue;
      for (const key of ['name', 'display_name'] as const) {
        const val = String(obj[key] ?? '').trim();
        const existing = await this.prisma.translations.findFirst({
          where: { translationable_type: 'App\\Models\\Zone', translationable_id: zoneId, locale, key },
        });
        if (val) {
          if (existing) {
            await this.prisma.translations.update({ where: { id: existing.id }, data: { value: val } });
          } else {
            await this.prisma.translations.create({
              data: { translationable_type: 'App\\Models\\Zone', translationable_id: zoneId, locale, key, value: val },
            });
          }
        } else if (existing) {
          await this.prisma.translations.delete({ where: { id: existing.id } });
        }
      }
    }
  }

  @Get('zones')
  async zonesList(@Query('search') search?: string) {
    const where: any = {};
    if (search && search.trim()) where.name = { contains: search.trim(), mode: 'insensitive' };
    const [zones, stores, dms, coordRows, languages] = await Promise.all([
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
          increased_delivery_fee: true,
          increased_delivery_fee_status: true,
          increase_delivery_charge_message: true,
          created_at: true,
        },
        orderBy: { id: 'desc' },
      }),
      this.prisma.stores.findMany({ select: { zone_id: true } }),
      this.prisma.delivery_men.findMany({ select: { zone_id: true } }),
      this.prisma.$queryRawUnsafe<Array<{ id: bigint; coords: string }>>(`SELECT id, coordinates::text AS coords FROM zones`),
      this.getConfiguredLanguages(),
    ]);
    const cMap = new Map<string, Array<{ lat: number; lng: number }>>();
    for (const r of coordRows) cMap.set(String(r.id), this.parsePgPolygon(r.coords));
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
    return { total: data.length, languages, data };
  }

  @Get('zones/:id')
  async zoneDetail(@Param('id') id: string) {
    const zoneId = BigInt(id);
    const [zone, coordRows, trRows, languages, allModules, moduleZones] = await Promise.all([
      this.prisma.zones.findUnique({
        where: { id: zoneId },
        select: {
          id: true,
          name: true,
          display_name: true,
          status: true,
          cash_on_delivery: true,
          digital_payment: true,
          offline_payment: true,
          increased_delivery_fee: true,
          increased_delivery_fee_status: true,
          increase_delivery_charge_message: true,
        },
      }),
      this.prisma.$queryRawUnsafe<Array<{ coords: string }>>(`SELECT coordinates::text AS coords FROM zones WHERE id = $1`, zoneId),
      this.prisma.translations.findMany({
        where: { translationable_type: 'App\\Models\\Zone', translationable_id: zoneId },
      }),
      this.getConfiguredLanguages(),
      this.prisma.modules.findMany({ select: { id: true, module_name: true, module_type: true, status: true }, orderBy: { id: 'asc' } }),
      this.prisma.module_zone.findMany({ where: { zone_id: zoneId } }),
    ]);
    if (!zone) throw new NotFoundException('Zone not found');

    const translations: Record<string, { name: string; display_name: string }> = {};
    for (const t of trRows) {
      if (!translations[t.locale]) translations[t.locale] = { name: '', display_name: '' };
      if (t.key === 'name') translations[t.locale].name = t.value || '';
      if (t.key === 'display_name') translations[t.locale].display_name = t.value || '';
    }

    return {
      languages,
      all_modules: allModules,
      module_zones: moduleZones,
      data: {
        ...zone,
        polygon: this.parsePgPolygon(coordRows[0]?.coords),
        translations,
      },
    };
  }

  @Put('zones/:id/toggle')
  async toggleZone(@Param('id') id: string, @Body() b: { field: string; value: number }) {
    const allowed = ['status', 'digital_payment', 'cash_on_delivery', 'offline_payment'];
    if (!allowed.includes(b.field)) throw new BadRequestException('Invalid field');
    await this.prisma.zones.update({
      where: { id: BigInt(id) },
      data: { [b.field]: Number(b.value), updated_at: new Date() } as any,
    });
    return { message: 'Zone updated successfully' };
  }

  @Post('zones')
  async createZone(
    @Body()
    b: {
      name: string;
      display_name?: string;
      coordinates: Array<{ lat: number; lng: number }>;
      translations?: Record<string, { name?: string; display_name?: string }>;
    },
  ) {
    const name = String(b.name || '').trim();
    if (!name) throw new BadRequestException('Business Zone name is required');
    const coords = Array.isArray(b.coordinates) ? b.coordinates : [];
    if (coords.length < 3) {
      throw new BadRequestException('Please draw a zone polygon on the map (minimum 3 points required)');
    }
    const existing = await this.prisma.zones.findFirst({ where: { name } });
    if (existing) throw new BadRequestException('A zone with this name already exists');

    const displayName = String(b.display_name || name).trim();
    const polyStr = `(${coords.map((c) => `(${Number(c.lng)},${Number(c.lat)})`).join(',')})`;
    const now = new Date();
    const inserted = await this.prisma.$queryRawUnsafe<Array<{ id: bigint }>>(
      `INSERT INTO zones (name, display_name, coordinates, status, cash_on_delivery, digital_payment, offline_payment, created_at, updated_at)
       VALUES ($1, $2, $3::polygon, 1, 1, 1, 1, $4, $4) RETURNING id`,
      name,
      displayName,
      polyStr,
      now,
    );
    if (inserted[0]?.id) {
      await this.syncZoneTranslations(inserted[0].id, b.translations);
    }
    return { message: 'Business zone created successfully!' };
  }

  @Put('zones/:id')
  async updateZone(
    @Param('id') id: string,
    @Body()
    b: {
      name: string;
      display_name?: string;
      coordinates?: Array<{ lat: number; lng: number }>;
      translations?: Record<string, { name?: string; display_name?: string }>;
    },
  ) {
    const zoneId = BigInt(id);
    const existing = await this.prisma.zones.findUnique({ where: { id: zoneId }, select: { id: true, name: true } });
    if (!existing) throw new NotFoundException('Zone not found');

    const name = String(b.name || '').trim();
    if (!name) throw new BadRequestException('Business Zone name is required');
    const displayName = String(b.display_name || name).trim();
    const now = new Date();

    const coords = Array.isArray(b.coordinates) ? b.coordinates : [];
    if (coords.length >= 3) {
      const polyStr = `(${coords.map((c) => `(${Number(c.lng)},${Number(c.lat)})`).join(',')})`;
      await this.prisma.$executeRawUnsafe(
        `UPDATE zones SET name = $1, display_name = $2, coordinates = $3::polygon, updated_at = $4 WHERE id = $5`,
        name,
        displayName,
        polyStr,
        now,
        zoneId,
      );
    } else {
      await this.prisma.zones.update({
        where: { id: zoneId },
        data: { name, display_name: displayName, updated_at: now },
      });
    }
    await this.syncZoneTranslations(zoneId, b.translations);
    return { message: 'Zone updated successfully!' };
  }

  @Put('zones/:id/module-setup')
  async updateZoneModuleSetup(
    @Param('id') id: string,
    @Body()
    b: {
      cash_on_delivery?: boolean | number;
      digital_payment?: boolean | number;
      offline_payment?: boolean | number;
      increased_delivery_fee_status?: boolean | number;
      increased_delivery_fee?: number | string;
      increase_delivery_charge_message?: string;
      modules?: Array<{
        module_id: string | number;
        per_km_shipping_charge?: number | string | null;
        minimum_shipping_charge?: number | string | null;
        maximum_shipping_charge?: number | string | null;
        maximum_cod_order_amount?: number | string | null;
      }>;
    },
  ) {
    const zoneId = BigInt(id);
    const cod = b.cash_on_delivery ? 1 : 0;
    const digital = b.digital_payment ? 1 : 0;
    const offline = b.offline_payment ? 1 : 0;
    if (!cod && !digital && !offline) {
      throw new BadRequestException('Must select at least one payment method');
    }

    const incStatus = b.increased_delivery_fee_status ? 1 : 0;
    const incFee = incStatus ? Number(b.increased_delivery_fee || 0) : 0;
    const incMsg = incStatus ? String(b.increase_delivery_charge_message || '').trim() : null;

    await this.prisma.zones.update({
      where: { id: zoneId },
      data: {
        cash_on_delivery: cod,
        digital_payment: digital,
        offline_payment: offline,
        increased_delivery_fee_status: incStatus,
        increased_delivery_fee: incFee,
        increase_delivery_charge_message: incMsg,
        updated_at: new Date(),
      },
    });

    await this.prisma.module_zone.deleteMany({ where: { zone_id: zoneId } });
    const mods = Array.isArray(b.modules) ? b.modules : [];
    for (const m of mods) {
      if (!m.module_id) continue;
      const toNum = (v: any) => (v === '' || v === null || v === undefined ? null : Number(v));
      await this.prisma.module_zone.create({
        data: {
          zone_id: zoneId,
          module_id: BigInt(m.module_id),
          per_km_shipping_charge: toNum(m.per_km_shipping_charge),
          minimum_shipping_charge: toNum(m.minimum_shipping_charge),
          maximum_shipping_charge: toNum(m.maximum_shipping_charge),
          maximum_cod_order_amount: toNum(m.maximum_cod_order_amount),
        },
      });
    }

    return { message: 'Zone settings updated successfully!' };
  }

  @Delete('zones/:id')
  async deleteZone(@Param('id') id: string) {
    const zoneId = BigInt(id);
    await this.prisma.module_zone.deleteMany({ where: { zone_id: zoneId } });
    await this.prisma.translations.deleteMany({
      where: { translationable_type: 'App\\Models\\Zone', translationable_id: zoneId },
    });
    await this.prisma.zones.delete({ where: { id: zoneId } });
    return { message: 'Zone deleted successfully' };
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
  async subPackages(@Query('search') search?: string, @Query('time_filter') timeFilter = 'all') {
    const where: any = {};
    if (search && search.trim()) where.package_name = { contains: search.trim(), mode: 'insensitive' };

    const txWhere: any = {};
    const now = new Date();
    if (timeFilter === 'this_year') {
      txWhere.created_at = { gte: new Date(now.getFullYear(), 0, 1) };
    } else if (timeFilter === 'this_month') {
      txWhere.created_at = { gte: new Date(now.getFullYear(), now.getMonth(), 1) };
    } else if (timeFilter === 'this_week') {
      const start = new Date(now);
      start.setDate(now.getDate() - now.getDay());
      start.setHours(0, 0, 0, 0);
      txWhere.created_at = { gte: start };
    }

    const [pkgs, txns, subs] = await Promise.all([
      this.prisma.subscription_packages.findMany({ where, orderBy: { id: 'desc' } }),
      this.prisma.subscription_transactions.findMany({ where: txWhere, select: { package_id: true, paid_amount: true } }),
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

  @Get('subscription/packages/:id')
  async subPackageDetail(@Param('id') id: string) {
    const pkgId = BigInt(id);
    const pkg = await this.prisma.subscription_packages.findUnique({ where: { id: pkgId } });
    if (!pkg) throw new NotFoundException('Subscription package not found');
    const [subs, txns, stores] = await Promise.all([
      this.prisma.store_subscriptions.findMany({ where: { package_id: pkgId } }),
      this.prisma.subscription_transactions.findMany({ where: { package_id: pkgId }, orderBy: { id: 'desc' }, take: 100 }),
      this.prisma.stores.findMany({ select: { id: true, name: true } }),
    ]);
    const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
    const now = new Date();
    const activeSubs = subs.filter((s) => s.status === 1 && s.expiry_date >= now).length;
    const totalEarning = txns.reduce((a, t) => a + Number(t.paid_amount || 0), 0);
    return {
      data: {
        ...pkg,
        active_subscribers: activeSubs,
        total_subscribers: subs.length,
        total_earning: totalEarning,
      },
      transactions: txns.map((t) => ({
        ...t,
        paid_amount: Number(t.paid_amount || 0),
        store_name: sMap.get(String(t.store_id)) || 'Store',
      })),
    };
  }

  @Post('subscription/packages')
  async createSubPackage(@Body() b: any) {
    if (!b.package_name || !String(b.package_name).trim()) {
      throw new BadRequestException('Package name is required');
    }
    const created = await this.prisma.subscription_packages.create({
      data: {
        package_name: String(b.package_name).trim(),
        text: b.text ? String(b.text).trim() : null,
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
    return { message: 'Subscription package created successfully', data: created };
  }

  @Put('subscription/packages/:id')
  async updateSubPackage(@Param('id') id: string, @Body() b: any) {
    const pkgId = BigInt(id);
    const existing = await this.prisma.subscription_packages.findUnique({ where: { id: pkgId } });
    if (!existing) throw new NotFoundException('Subscription package not found');
    const updated = await this.prisma.subscription_packages.update({
      where: { id: pkgId },
      data: {
        ...(b.package_name !== undefined ? { package_name: String(b.package_name).trim() } : {}),
        ...(b.text !== undefined ? { text: b.text ? String(b.text).trim() : null } : {}),
        ...(b.price !== undefined ? { price: Number(b.price) } : {}),
        ...(b.validity !== undefined ? { validity: Number(b.validity) } : {}),
        ...(b.max_order !== undefined ? { max_order: String(b.max_order) } : {}),
        ...(b.max_product !== undefined ? { max_product: String(b.max_product) } : {}),
        ...(b.pos !== undefined ? { pos: b.pos ? 1 : 0 } : {}),
        ...(b.mobile_app !== undefined ? { mobile_app: b.mobile_app ? 1 : 0 } : {}),
        ...(b.chat !== undefined ? { chat: b.chat ? 1 : 0 } : {}),
        ...(b.review !== undefined ? { review: b.review ? 1 : 0 } : {}),
        ...(b.self_delivery !== undefined ? { self_delivery: b.self_delivery ? 1 : 0 } : {}),
        updated_at: new Date(),
      },
    });
    return { message: 'Subscription package updated successfully', data: updated };
  }

  @Put('subscription/packages/:id/status')
  async toggleSubPackage(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.subscription_packages.update({
      where: { id: BigInt(id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated successfully' };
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

  @Get('subscription/subscriber/:storeId')
  async subscriberDetail(@Param('storeId') storeId: string) {
    const sid = BigInt(storeId);
    const store = await this.prisma.stores.findUnique({ where: { id: sid } });
    if (!store) throw new NotFoundException('Store not found');
    const [owner, sub, txns, packages] = await Promise.all([
      this.prisma.vendors.findUnique({
        where: { id: store.vendor_id },
        select: { id: true, f_name: true, l_name: true, phone: true, email: true, image: true },
      }),
      this.prisma.store_subscriptions.findFirst({
        where: { store_id: sid },
        orderBy: { id: 'desc' },
      }),
      this.prisma.subscription_transactions.findMany({
        where: { store_id: sid },
        orderBy: { id: 'desc' },
      }),
      this.prisma.subscription_packages.findMany({
        where: { status: 1 },
        orderBy: { price: 'asc' },
      }),
    ]);

    const currentPackage = sub
      ? packages.find((p) => String(p.id) === String(sub.package_id)) ||
        (await this.prisma.subscription_packages.findUnique({ where: { id: sub.package_id } }))
      : null;

    const now = new Date();
    const isExpired = !sub || sub.expiry_date < now || sub.status === 0;
    const totalBill = txns.reduce((a, t) => a + Number(t.paid_amount || 0), 0);
    const pkgMap = new Map(packages.map((p) => [String(p.id), p.package_name]));

    return {
      store,
      owner,
      subscription: sub
        ? {
            ...sub,
            is_expired: isExpired,
            package_name: currentPackage?.package_name || 'Package',
            package_price: currentPackage?.price || 0,
            package_validity: currentPackage?.validity || sub.validity || 0,
          }
        : null,
      current_package: currentPackage,
      total_bill: totalBill,
      number_of_uses: sub ? Number(sub.total_package_renewed || 0) + 1 : 0,
      transactions: txns.map((t) => ({
        ...t,
        package_name: pkgMap.get(String(t.package_id)) || 'Package',
      })),
      packages,
    };
  }

  @Post('subscription/subscriber/:storeId/change-plan')
  async changeSubscriberPlan(
    @Param('storeId') storeId: string,
    @Body() body: { package_id: number; payment_method?: string },
  ) {
    const sid = BigInt(storeId);
    if (!body?.package_id) throw new BadRequestException('package_id is required');
    const [store, pkg, existingSub] = await Promise.all([
      this.prisma.stores.findUnique({ where: { id: sid } }),
      this.prisma.subscription_packages.findUnique({ where: { id: BigInt(body.package_id) } }),
      this.prisma.store_subscriptions.findFirst({ where: { store_id: sid }, orderBy: { id: 'desc' } }),
    ]);
    if (!store) throw new NotFoundException('Store not found');
    if (!pkg) throw new NotFoundException('Subscription package not found');

    const now = new Date();
    const isRenew = Boolean(existingSub && String(existingSub.package_id) === String(pkg.id));
    const baseDate = isRenew && existingSub && existingSub.expiry_date > now ? existingSub.expiry_date : now;
    const expiryDate = new Date(baseDate.getTime() + Number(pkg.validity || 30) * 86400_000);

    let savedSub: any;
    if (existingSub) {
      savedSub = await this.prisma.store_subscriptions.update({
        where: { id: existingSub.id },
        data: {
          package_id: pkg.id,
          expiry_date: expiryDate,
          max_order: pkg.max_order,
          max_product: pkg.max_product,
          pos: pkg.pos,
          mobile_app: pkg.mobile_app,
          chat: pkg.chat,
          review: pkg.review,
          self_delivery: pkg.self_delivery,
          status: 1,
          is_trial: 0,
          is_canceled: 0,
          total_package_renewed: Number(existingSub.total_package_renewed || 0) + 1,
          validity: pkg.validity,
          updated_at: now,
        },
      });
    } else {
      savedSub = await this.prisma.store_subscriptions.create({
        data: {
          package_id: pkg.id,
          store_id: sid,
          expiry_date: expiryDate,
          max_order: pkg.max_order,
          max_product: pkg.max_product,
          pos: pkg.pos,
          mobile_app: pkg.mobile_app,
          chat: pkg.chat,
          review: pkg.review,
          self_delivery: pkg.self_delivery,
          status: 1,
          is_trial: 0,
          is_canceled: 0,
          total_package_renewed: 0,
          validity: pkg.validity,
          created_at: now,
          updated_at: now,
        },
      });
    }

    await this.prisma.stores.update({
      where: { id: sid },
      data: {
        package_id: pkg.id,
        store_business_model: 'subscription',
        status: 1,
        updated_at: now,
      },
    });

    await this.prisma.subscription_transactions.create({
      data: {
        package_id: pkg.id,
        store_id: sid,
        store_subscription_id: savedSub.id,
        price: Number(pkg.price || 0),
        previous_due: 0,
        validity: Number(pkg.validity || 30),
        payment_method: body.payment_method || 'manual_payment_admin',
        payment_status: 'success',
        reference: `ADM-${Date.now()}`,
        paid_amount: Number(pkg.price || 0),
        discount: 0,
        package_details: JSON.stringify({
          package_name: pkg.package_name,
          price: pkg.price,
          validity: pkg.validity,
          max_order: pkg.max_order,
          max_product: pkg.max_product,
        }),
        created_by: 'admin',
        is_trial: 0,
        transaction_status: 1,
        plan_type: isRenew ? 'renew' : 'new_plan',
        created_at: now,
        updated_at: now,
      },
    });

    return {
      message: isRenew ? 'Subscription plan renewed successfully!' : 'Subscription plan shifted successfully!',
      subscription: savedSub,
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

  @Put('social-media/:id')
  async updateSocialMedia(@Param('id') id: string, @Body() b: { name?: string; link?: string }) {
    const data: any = { updated_at: new Date() };
    if (b.name !== undefined) data.name = b.name;
    if (b.link !== undefined) data.link = b.link;
    const updated = await this.prisma.social_media.update({ where: { id: BigInt(id) }, data });
    return { message: 'Social media updated', data: updated };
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
  async saveDataSettings(@Body() body: { type?: string; items: Record<string, any> }) {
    const now = new Date();
    const type = body.type || 'admin_landing_page';
    for (const [key, rawValue] of Object.entries(body.items || {})) {
      const value = typeof rawValue === 'object' && rawValue !== null ? JSON.stringify(rawValue) : String(rawValue ?? '');
      const existing = await this.prisma.data_settings.findFirst({ where: { key, type } });
      if (existing) {
        await this.prisma.data_settings.update({ where: { id: existing.id }, data: { value, updated_at: now } });
      } else {
        await this.prisma.data_settings.create({ data: { key, value, type, created_at: now, updated_at: now } });
      }
    }
    return { message: 'Settings saved successfully' };
  }

  // ==================== 6B. LANDING PAGE IMAGE UPLOAD & CRUD ====================
  @Post('landing/upload-image')
  @UseInterceptors(FileInterceptor('image', { storage: landingStorage }))
  async uploadLandingImage(
    @UploadedFile() file?: Express.Multer.File,
    @Body('type') type?: string,
    @Body('key') key?: string,
  ) {
    if (!file) throw new BadRequestException('Image file is required');
    const url = `/uploads/landing/${file.filename}`;
    if (type && key) {
      const now = new Date();
      const existing = await this.prisma.data_settings.findFirst({ where: { key, type } });
      if (existing) {
        await this.prisma.data_settings.update({ where: { id: existing.id }, data: { value: file.filename, updated_at: now } });
      } else {
        await this.prisma.data_settings.create({ data: { key, value: file.filename, type, created_at: now, updated_at: now } });
      }
    }
    return { message: 'Image uploaded', filename: file.filename, url };
  }

  // --- Admin Promotional Banners ---
  @Get('landing/admin/promotional-banners')
  async adminPromoBanners() {
    const data = await this.prisma.admin_promotional_banners.findMany({ orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  @Post('landing/admin/promotional-banners')
  async createAdminPromoBanner(@Body() b: any) {
    const created = await this.prisma.admin_promotional_banners.create({
      data: {
        title: String(b.title || '').trim(),
        sub_title: String(b.sub_title || '').trim(),
        image: b.image || null,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Promotional banner added', data: created };
  }

  @Put('landing/admin/promotional-banners/:id')
  async updateAdminPromoBanner(@Param('id') id: string, @Body() b: any) {
    const data: any = { updated_at: new Date() };
    if (b.title !== undefined) data.title = String(b.title).trim();
    if (b.sub_title !== undefined) data.sub_title = String(b.sub_title).trim();
    if (b.image !== undefined) data.image = b.image;
    const updated = await this.prisma.admin_promotional_banners.update({ where: { id: BigInt(id) }, data });
    return { message: 'Promotional banner updated', data: updated };
  }

  @Put('landing/admin/promotional-banners/:id/status')
  async toggleAdminPromoBanner(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.admin_promotional_banners.update({
      where: { id: BigInt(id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated' };
  }

  @Delete('landing/admin/promotional-banners/:id')
  async deleteAdminPromoBanner(@Param('id') id: string) {
    await this.prisma.admin_promotional_banners.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // --- Admin Feature List ---
  @Get('landing/admin/features')
  async adminFeatures() {
    const data = await this.prisma.admin_features.findMany({ orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  @Post('landing/admin/features')
  async createAdminFeature(@Body() b: any) {
    const created = await this.prisma.admin_features.create({
      data: {
        title: String(b.title || '').trim(),
        sub_title: String(b.sub_title || '').trim(),
        image: b.image || null,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Feature added', data: created };
  }

  @Put('landing/admin/features/:id')
  async updateAdminFeature(@Param('id') id: string, @Body() b: any) {
    const data: any = { updated_at: new Date() };
    if (b.title !== undefined) data.title = String(b.title).trim();
    if (b.sub_title !== undefined) data.sub_title = String(b.sub_title).trim();
    if (b.image !== undefined) data.image = b.image;
    const updated = await this.prisma.admin_features.update({ where: { id: BigInt(id) }, data });
    return { message: 'Feature updated', data: updated };
  }

  @Put('landing/admin/features/:id/status')
  async toggleAdminFeature(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.admin_features.update({
      where: { id: BigInt(id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated' };
  }

  @Delete('landing/admin/features/:id')
  async deleteAdminFeature(@Param('id') id: string) {
    await this.prisma.admin_features.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // --- Admin Special Criteria (Why Choose Us) ---
  @Get('landing/admin/criteria')
  async adminCriteria() {
    const data = await this.prisma.admin_special_criterias.findMany({ orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  @Post('landing/admin/criteria')
  async createAdminCriteria(@Body() b: any) {
    const created = await this.prisma.admin_special_criterias.create({
      data: {
        title: String(b.title || '').trim(),
        image: b.image || null,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Criteria added', data: created };
  }

  @Put('landing/admin/criteria/:id')
  async updateAdminCriteria(@Param('id') id: string, @Body() b: any) {
    const data: any = { updated_at: new Date() };
    if (b.title !== undefined) data.title = String(b.title).trim();
    if (b.image !== undefined) data.image = b.image;
    const updated = await this.prisma.admin_special_criterias.update({ where: { id: BigInt(id) }, data });
    return { message: 'Criteria updated', data: updated };
  }

  @Put('landing/admin/criteria/:id/status')
  async toggleAdminCriteria(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.admin_special_criterias.update({
      where: { id: BigInt(id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated' };
  }

  @Delete('landing/admin/criteria/:id')
  async deleteAdminCriteria(@Param('id') id: string) {
    await this.prisma.admin_special_criterias.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // --- Admin Testimonials ---
  @Get('landing/admin/testimonials')
  async adminTestimonials() {
    const data = await this.prisma.admin_testimonials.findMany({ orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  @Post('landing/admin/testimonials')
  async createAdminTestimonial(@Body() b: any) {
    const created = await this.prisma.admin_testimonials.create({
      data: {
        name: String(b.name || '').trim(),
        designation: String(b.designation || '').trim(),
        review: String(b.review || '').trim(),
        reviewer_image: b.reviewer_image || null,
        company_image: b.company_image || null,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Testimonial added', data: created };
  }

  @Put('landing/admin/testimonials/:id')
  async updateAdminTestimonial(@Param('id') id: string, @Body() b: any) {
    const data: any = { updated_at: new Date() };
    if (b.name !== undefined) data.name = String(b.name).trim();
    if (b.designation !== undefined) data.designation = String(b.designation).trim();
    if (b.review !== undefined) data.review = String(b.review).trim();
    if (b.reviewer_image !== undefined) data.reviewer_image = b.reviewer_image;
    if (b.company_image !== undefined) data.company_image = b.company_image;
    const updated = await this.prisma.admin_testimonials.update({ where: { id: BigInt(id) }, data });
    return { message: 'Testimonial updated', data: updated };
  }

  @Put('landing/admin/testimonials/:id/status')
  async toggleAdminTestimonial(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.admin_testimonials.update({
      where: { id: BigInt(id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated' };
  }

  @Delete('landing/admin/testimonials/:id')
  async deleteAdminTestimonial(@Param('id') id: string) {
    await this.prisma.admin_testimonials.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // --- React Testimonials ---
  @Get('landing/react/testimonials')
  async reactTestimonials() {
    const data = await this.prisma.react_testimonials.findMany({ orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  @Post('landing/react/testimonials')
  async createReactTestimonial(@Body() b: any) {
    const created = await this.prisma.react_testimonials.create({
      data: {
        name: String(b.name || '').trim(),
        designation: String(b.designation || '').trim(),
        review: String(b.review || '').trim(),
        reviewer_image: b.reviewer_image || null,
        company_image: b.company_image || null,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'React testimonial added', data: created };
  }

  @Put('landing/react/testimonials/:id')
  async updateReactTestimonial(@Param('id') id: string, @Body() b: any) {
    const data: any = { updated_at: new Date() };
    if (b.name !== undefined) data.name = String(b.name).trim();
    if (b.designation !== undefined) data.designation = String(b.designation).trim();
    if (b.review !== undefined) data.review = String(b.review).trim();
    if (b.reviewer_image !== undefined) data.reviewer_image = b.reviewer_image;
    if (b.company_image !== undefined) data.company_image = b.company_image;
    const updated = await this.prisma.react_testimonials.update({ where: { id: BigInt(id) }, data });
    return { message: 'React testimonial updated', data: updated };
  }

  @Put('landing/react/testimonials/:id/status')
  async toggleReactTestimonial(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.react_testimonials.update({
      where: { id: BigInt(id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated' };
  }

  @Delete('landing/react/testimonials/:id')
  async deleteReactTestimonial(@Param('id') id: string) {
    await this.prisma.react_testimonials.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // --- Flutter Special Criteria ---
  @Get('landing/flutter/criteria')
  async flutterCriteria() {
    const data = await this.prisma.flutter_special_criterias.findMany({ orderBy: { id: 'desc' } });
    return { total: data.length, data };
  }

  @Post('landing/flutter/criteria')
  async createFlutterCriteria(@Body() b: any) {
    const created = await this.prisma.flutter_special_criterias.create({
      data: {
        title: String(b.title || '').trim(),
        image: b.image || null,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Flutter criteria added', data: created };
  }

  @Put('landing/flutter/criteria/:id')
  async updateFlutterCriteria(@Param('id') id: string, @Body() b: any) {
    const data: any = { updated_at: new Date() };
    if (b.title !== undefined) data.title = String(b.title).trim();
    if (b.image !== undefined) data.image = b.image;
    const updated = await this.prisma.flutter_special_criterias.update({ where: { id: BigInt(id) }, data });
    return { message: 'Flutter criteria updated', data: updated };
  }

  @Put('landing/flutter/criteria/:id/status')
  async toggleFlutterCriteria(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.flutter_special_criterias.update({
      where: { id: BigInt(id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated' };
  }

  @Delete('landing/flutter/criteria/:id')
  async deleteFlutterCriteria(@Param('id') id: string) {
    await this.prisma.flutter_special_criterias.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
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

  @Post('offline-payment-methods')
  async createOfflinePayment(@Body() b: any) {
    if (!b.method_name?.trim()) throw new BadRequestException('Method name is required');
    const created = await this.prisma.offline_payment_methods.create({
      data: {
        method_name: String(b.method_name).trim(),
        method_fields: typeof b.method_fields === 'string' ? b.method_fields : JSON.stringify(b.method_fields || []),
        method_informations: typeof b.method_informations === 'string' ? b.method_informations : JSON.stringify(b.method_informations || []),
        status: b.status !== undefined ? (Number(b.status) ? 1 : 0) : 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Offline payment method added', data: created };
  }

  @Put('offline-payment-methods/:id')
  async updateOfflinePayment(@Param('id') id: string, @Body() b: any) {
    const data: any = { updated_at: new Date() };
    if (b.method_name !== undefined) data.method_name = String(b.method_name).trim();
    if (b.method_fields !== undefined) {
      data.method_fields = typeof b.method_fields === 'string' ? b.method_fields : JSON.stringify(b.method_fields || []);
    }
    if (b.method_informations !== undefined) {
      data.method_informations = typeof b.method_informations === 'string' ? b.method_informations : JSON.stringify(b.method_informations || []);
    }
    const updated = await this.prisma.offline_payment_methods.update({ where: { id: BigInt(id) }, data });
    return { message: 'Offline payment method updated', data: updated };
  }

  @Put('offline-payment-methods/:id/status')
  async toggleOfflinePayment(@Param('id') id: string, @Body('status') status: number) {
    await this.prisma.offline_payment_methods.update({
      where: { id: BigInt(id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Status updated' };
  }

  @Delete('offline-payment-methods/:id')
  async deleteOfflinePayment(@Param('id') id: string) {
    await this.prisma.offline_payment_methods.delete({ where: { id: BigInt(id) } });
    return { message: 'Deleted' };
  }

  // ==================== 7B. 3RD PARTY ADDON SETTINGS (PAYMENT & SMS GATEWAYS) ====================
  @Get('addon-settings')
  async getAddonSettings(@Query('type') type?: string) {
    const where: any = type ? { settings_type: type } : {};
    const rows = await this.prisma.addon_settings.findMany({ where, orderBy: { key_name: 'asc' } });
    return { total: rows.length, data: rows };
  }

  @Put('addon-settings/:keyName')
  async upsertAddonSetting(@Param('keyName') keyName: string, @Body() b: any) {
    const now = new Date();
    const settingsType = b.settings_type || 'payment_config';
    const mode = b.mode === 'test' ? 'test' : 'live';
    const isActive = Number(b.is_active) ? 1 : 0;
    const liveStr = typeof b.live_values === 'string' ? b.live_values : JSON.stringify(b.live_values || {});
    const testStr = typeof b.test_values === 'string' ? b.test_values : JSON.stringify(b.test_values || b.live_values || {});
    const addStr = b.additional_data !== undefined
      ? (typeof b.additional_data === 'string' ? b.additional_data : JSON.stringify(b.additional_data))
      : undefined;

    const existing = await this.prisma.addon_settings.findFirst({ where: { key_name: keyName, settings_type: settingsType } });
    if (existing) {
      const updated = await this.prisma.addon_settings.update({
        where: { id: existing.id },
        data: {
          mode,
          is_active: isActive,
          live_values: liveStr,
          test_values: testStr,
          ...(addStr !== undefined ? { additional_data: addStr } : {}),
          updated_at: now,
        },
      });
      return { message: 'Configuration updated successfully', data: updated };
    }
    const created = await this.prisma.addon_settings.create({
      data: {
        id: crypto.randomUUID(),
        key_name: keyName,
        settings_type: settingsType,
        mode,
        is_active: isActive,
        live_values: liveStr,
        test_values: testStr,
        additional_data: addStr ?? null,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'Configuration saved successfully', data: created };
  }

  // ==================== 7C. FIREBASE PUSH NOTIFICATION MESSAGES ====================
  @Get('fcm-messages')
  async getFcmMessages(@Query('module_type') moduleType = 'grocery') {
    const rows = await this.prisma.notification_messages.findMany({
      where: { module_type: moduleType },
      orderBy: { id: 'asc' },
    });
    return { total: rows.length, data: rows };
  }

  @Post('fcm-messages/bulk')
  async saveFcmMessages(@Body() body: { module_type: string; messages: Array<{ key: string; message: string; status: number }> }) {
    const now = new Date();
    const moduleType = body.module_type || 'grocery';
    for (const m of body.messages || []) {
      const existing = await this.prisma.notification_messages.findFirst({
        where: { module_type: moduleType, key: m.key },
      });
      if (existing) {
        await this.prisma.notification_messages.update({
          where: { id: existing.id },
          data: { message: m.message ?? '', status: Number(m.status) ? 1 : 0, updated_at: now },
        });
      } else {
        await this.prisma.notification_messages.create({
          data: { module_type: moduleType, key: m.key, message: m.message ?? '', status: Number(m.status) ? 1 : 0, created_at: now, updated_at: now },
        });
      }
    }
    return { message: 'Firebase notification messages saved successfully' };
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

  // ==================== 9. CLEAN DATABASE (EXACT LIVE TABLE COUNTS) ====================
  @Get('db-tables')
  async dbTables() {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ relname: string; row_count: number }>>(
      `SELECT table_name AS relname,
              (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::int AS row_count
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_type = 'BASE TABLE'
         AND table_name <> '_prisma_migrations'
       ORDER BY table_name ASC`,
    );
    const data = rows.map((r) => ({
      name: r.relname.charAt(0).toUpperCase() + r.relname.slice(1).replaceAll('_', ' '),
      table: r.relname,
      count: Number(r.row_count || 0),
    }));
    return { total: data.length, data };
  }

  @Post('db-clean')
  async cleanDbTables(@Body() body: { tables?: string[] }) {
    const requested = Array.isArray(body?.tables) ? body.tables : [];
    if (!requested.length) throw new BadRequestException('Select at least one table to clean');
    const protectedTables = new Set([
      '_prisma_migrations',
      'admins',
      'admin_roles',
      'business_settings',
      'currencies',
      'modules',
      'zones',
    ]);
    const existingRows = await this.prisma.$queryRawUnsafe<Array<{ table_name: string }>>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const validTables = new Set(existingRows.map((r) => r.table_name));
    const cleaned: string[] = [];
    for (const tbl of requested) {
      if (!/^[a-z0-9_]+$/i.test(tbl) || !validTables.has(tbl) || protectedTables.has(tbl)) continue;
      await this.prisma.$executeRawUnsafe(`TRUNCATE TABLE "public"."${tbl}" RESTART IDENTITY CASCADE`);
      cleaned.push(tbl);
    }
    return { message: `Cleaned ${cleaned.length} table(s) successfully`, cleaned };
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

  @Post('logo-upload')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'logo', maxCount: 1 },
        { name: 'icon', maxCount: 1 },
      ],
      { storage: businessStorage },
    ),
  )
  async uploadBusinessImages(
    @UploadedFiles() files?: { logo?: Express.Multer.File[]; icon?: Express.Multer.File[] },
  ) {
    const now = new Date();
    const saved: Record<string, string> = {};
    for (const key of ['logo', 'icon'] as const) {
      const f = files?.[key]?.[0];
      if (!f) continue;
      saved[key] = f.filename;
      const existing = await this.prisma.business_settings.findFirst({ where: { key } });
      if (existing) {
        await this.prisma.business_settings.update({ where: { id: existing.id }, data: { value: f.filename, updated_at: now } });
      } else {
        await this.prisma.business_settings.create({ data: { key, value: f.filename, created_at: now, updated_at: now } });
      }
    }
    return { message: 'Images uploaded successfully', data: saved };
  }

  @Put('cancel-reasons/:id')
  async updateCancelReason(@Param('id') id: string, @Body() b: { reason: string; user_type?: string }) {
    if (!b.reason?.trim()) throw new BadRequestException('Reason required');
    const updated = await this.prisma.order_cancel_reasons.update({
      where: { id: BigInt(id) },
      data: {
        reason: b.reason.trim(),
        ...(b.user_type ? { user_type: b.user_type } : {}),
        updated_at: new Date(),
      },
    });
    return { message: 'Cancel reason updated', data: updated };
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

  @Put('automated-messages/:id')
  async updateAutomatedMessage(@Param('id') id: string, @Body() b: { message: string }) {
    if (!b.message?.trim()) throw new BadRequestException('Message required');
    const updated = await this.prisma.automated_messages.update({
      where: { id: BigInt(id) },
      data: { message: b.message.trim(), updated_at: new Date() },
    });
    return { message: 'Automated message updated', data: updated };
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
