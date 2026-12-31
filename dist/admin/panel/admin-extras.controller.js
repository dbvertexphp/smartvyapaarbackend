"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminExtrasController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const bcrypt = __importStar(require("bcryptjs"));
const fs_1 = require("fs");
const promises_1 = require("fs/promises");
const path_1 = require("path");
const auth_guard_1 = require("../../auth/auth.guard");
const prisma_service_1 = require("../../prisma/prisma.service");
let AdminExtrasController = class AdminExtrasController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async dispatchOverview() {
        const [dms, orders, modules] = await Promise.all([
            this.prisma.delivery_men.findMany({
                where: { application_status: 'approved', type: 'zone_wise' },
                select: { id: true, f_name: true, l_name: true, phone: true, image: true, active: true, status: true, current_orders: true, zone_id: true },
            }),
            this.prisma.orders.findMany({
                where: { order_status: { in: ['pending', 'confirmed', 'processing', 'handover', 'picked_up', 'accepted'] } },
                select: { id: true, module_id: true, order_status: true, delivery_man_id: true },
            }),
            this.prisma.modules.findMany({ where: { status: 1 }, select: { id: true, module_name: true }, orderBy: { id: 'asc' } }),
        ]);
        const activeDm = dms.filter((d) => d.active === 1 && d.status === 1);
        const inactiveDm = dms.filter((d) => d.active === 0 && d.status === 1);
        const suspendedDm = dms.filter((d) => d.status === 0);
        const fullyBooked = activeDm.filter((d) => (d.current_orders || 0) >= 3);
        const available = activeDm.filter((d) => (d.current_orders || 0) < 3);
        let unassigned = 0;
        let accepted = 0;
        let outForDelivery = 0;
        const modCounts = new Map();
        for (const o of orders) {
            const st = o.order_status || '';
            const isUnassigned = !o.delivery_man_id && ['pending', 'confirmed', 'processing', 'handover'].includes(st);
            const isOngoing = ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'].includes(st);
            if (isUnassigned)
                unassigned++;
            if (st === 'accepted' || (o.delivery_man_id && ['confirmed', 'processing', 'handover'].includes(st)))
                accepted++;
            if (st === 'picked_up')
                outForDelivery++;
            const k = String(o.module_id);
            const cur = modCounts.get(k) || { unassigned: 0, ongoing: 0 };
            if (isUnassigned)
                cur.unassigned++;
            if (isOngoing)
                cur.ongoing++;
            modCounts.set(k, cur);
        }
        const module_counts = modules.map((m) => {
            const c = modCounts.get(String(m.id)) || { unassigned: 0, ongoing: 0 };
            return { id: m.id, module_name: m.module_name, unassigned: c.unassigned, ongoing: c.ongoing, total: c.unassigned + c.ongoing };
        });
        return {
            dm_stats: {
                active: activeDm.length,
                inactive: inactiveDm.length,
                suspended: suspendedDm.length,
                fully_booked: fullyBooked.length,
                available: available.length,
            },
            order_stats: {
                unassigned,
                accepted,
                out_for_delivery: outForDelivery,
            },
            active_dms: activeDm,
            module_counts,
        };
    }
    async dispatchList(moduleId, type, search) {
        const where = { module_id: BigInt(moduleId) };
        if (type === 'searching_for_deliverymen') {
            where.delivery_man_id = null;
            where.order_status = { in: ['pending', 'confirmed', 'processing', 'handover'] };
        }
        else {
            where.order_status = { in: ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'] };
        }
        if (search && /^\d+$/.test(search.trim()))
            where.id = BigInt(search.trim());
        const [orders, stores, users] = await Promise.all([
            this.prisma.orders.findMany({ where, orderBy: { id: 'desc' }, take: 500 }),
            this.prisma.stores.findMany({ select: { id: true, name: true } }),
            this.prisma.users.findMany({ select: { id: true, f_name: true, l_name: true, phone: true } }),
        ]);
        const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
        const uMap = new Map(users.map((u) => [String(u.id), { name: `${u.f_name || ''} ${u.l_name || ''}`.trim(), phone: u.phone }]));
        const data = orders.map((o) => {
            const u = o.user_id ? uMap.get(String(o.user_id)) : null;
            return {
                ...o,
                order_amount: Number(o.order_amount || 0),
                store_name: o.store_id ? sMap.get(String(o.store_id)) || 'Store deleted!' : 'Store deleted!',
                customer_name: u?.name || null,
                customer_phone: u?.phone || null,
            };
        });
        return { total: data.length, data };
    }
    async storeWithdrawList(search, status = 'all') {
        const where = {};
        if (status === 'approved')
            where.approved = 1;
        else if (status === 'pending')
            where.approved = 0;
        else if (status === 'denied')
            where.approved = 2;
        const [rows, stores] = await Promise.all([
            this.prisma.withdraw_requests.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.stores.findMany({ select: { id: true, name: true, vendor_id: true } }),
        ]);
        const sMap = new Map(stores.map((s) => [String(s.vendor_id), s.name]));
        let data = rows.map((r) => ({
            ...r,
            amount: Number(r.amount || 0),
            store_name: r.vendor_id ? sMap.get(String(r.vendor_id)) || 'Store' : 'Store',
        }));
        if (search) {
            const q = search.toLowerCase();
            data = data.filter((r) => r.store_name.toLowerCase().includes(q));
        }
        return { total: data.length, data };
    }
    async usersOverview(zoneId) {
        const zFilter = zoneId && zoneId !== 'all' ? { zone_id: BigInt(zoneId) } : {};
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const yearStart = new Date(new Date().getFullYear(), 0, 1);
        const [totalCustomer, activeCustomer, blockedCustomer, newlyJoinedCustomer, yearUsers, totalDeliveryMan, activeDm, inactiveDm, blockedDm, newlyJoinedDm, pendingDm, totalEmployee, reviews, topDeliveryman, zones,] = await Promise.all([
            this.prisma.users.count({ where: zFilter }),
            this.prisma.users.count({ where: { ...zFilter, status: 1 } }),
            this.prisma.users.count({ where: { ...zFilter, status: 0 } }),
            this.prisma.users.count({ where: { ...zFilter, created_at: { gte: thirtyDaysAgo } } }),
            this.prisma.users.findMany({ where: { ...zFilter, created_at: { gte: yearStart } }, select: { created_at: true } }),
            this.prisma.delivery_men.count({ where: { ...zFilter, application_status: 'approved' } }),
            this.prisma.delivery_men.count({ where: { ...zFilter, application_status: 'approved', active: 1 } }),
            this.prisma.delivery_men.count({ where: { ...zFilter, application_status: 'approved', active: 0 } }),
            this.prisma.delivery_men.count({ where: { ...zFilter, application_status: 'approved', status: 0 } }),
            this.prisma.delivery_men.count({ where: { ...zFilter, created_at: { gte: thirtyDaysAgo } } }),
            this.prisma.delivery_men.count({ where: { application_status: 'pending' } }),
            this.prisma.admins.count({ where: { role_id: { not: BigInt(1) } } }),
            this.prisma.reviews.findMany({ select: { rating: true } }),
            this.prisma.delivery_men.findMany({ where: { ...zFilter, order_count: { gt: 0 } }, take: 6, orderBy: { order_count: 'desc' }, select: { id: true, f_name: true, l_name: true, phone: true, image: true, order_count: true } }),
            this.prisma.zones.findMany({ where: { status: 1 }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        const growth = new Array(12).fill(0);
        for (const u of yearUsers) {
            if (u.created_at)
                growth[u.created_at.getMonth()] += 1;
        }
        const totalRev = reviews.length || 1;
        const pos = reviews.filter((r) => r.rating >= 4).length;
        const good = reviews.filter((r) => r.rating === 3).length;
        const neu = reviews.filter((r) => r.rating === 2).length;
        const neg = reviews.filter((r) => r.rating <= 1).length;
        return {
            zones,
            totals: { customer: totalCustomer, delivery_man: totalDeliveryMan, employee: totalEmployee, pending_dm: pendingDm },
            customer_stats: { active: activeCustomer, newly_joined: newlyJoinedCustomer, blocked: blockedCustomer, growth },
            satisfaction: {
                total_reviews: reviews.length,
                positive: Math.round((pos / totalRev) * 100),
                good: Math.round((good / totalRev) * 100),
                neutral: Math.round((neu / totalRev) * 100),
                negative: Math.round((neg / totalRev) * 100),
            },
            deliveryman_stats: { active: activeDm, newly_joined: newlyJoinedDm, inactive: inactiveDm, blocked: blockedDm },
            top_deliveryman: topDeliveryman,
        };
    }
    async listDeliveryMen(search) {
        const where = search
            ? {
                OR: [
                    { f_name: { contains: search, mode: 'insensitive' } },
                    { l_name: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search, mode: 'insensitive' } },
                ],
            }
            : {};
        const data = await this.prisma.delivery_men.findMany({
            where,
            orderBy: { id: 'desc' },
            select: {
                id: true,
                f_name: true,
                l_name: true,
                phone: true,
                email: true,
                zone_id: true,
                status: true,
                active: true,
                order_count: true,
                current_orders: true,
                application_status: true,
                created_at: true,
            },
        });
        return { total: data.length, data };
    }
    async createDeliveryMan(body) {
        const now = new Date();
        const password = await bcrypt.hash(body.password || '12345678', 10);
        const dm = await this.prisma.delivery_men.create({
            data: {
                f_name: body.f_name,
                l_name: body.l_name || '',
                phone: body.phone,
                email: body.email || null,
                password,
                zone_id: body.zone_id ? BigInt(body.zone_id) : null,
                identity_type: body.identity_type || 'nid',
                identity_number: body.identity_number || '',
                status: 1,
                active: 1,
                application_status: 'approved',
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'Delivery man created', delivery_man: dm };
    }
    async toggleDeliveryManStatus(id, body) {
        const dm = await this.prisma.delivery_men.update({
            where: { id: BigInt(id) },
            data: { status: Number(body.status), updated_at: new Date() },
        });
        return { message: 'Delivery man status updated', delivery_man: dm };
    }
    async deleteDeliveryMan(id) {
        await this.prisma.delivery_men.delete({ where: { id: BigInt(id) } });
        return { message: 'Delivery man deleted' };
    }
    resolveCampaignImg(img) {
        if (!img || img === 'def.png')
            return null;
        if (/^https?:\/\//i.test(img))
            return img;
        const upPath = (0, path_1.join)(process.cwd(), 'uploads', 'campaign', img);
        if ((0, fs_1.existsSync)(upPath))
            return `http://localhost:5000/uploads/campaign/${img}`;
        return `http://localhost:5000/storage/campaign/${img}`;
    }
    resolveStoreLogo(logo) {
        if (!logo)
            return null;
        if (/^https?:\/\//i.test(logo))
            return logo;
        const upPath = (0, path_1.join)(process.cwd(), 'uploads', 'store', logo);
        if ((0, fs_1.existsSync)(upPath))
            return `http://localhost:5000/uploads/store/${logo}`;
        return `http://localhost:5000/storage/store/${logo}`;
    }
    async saveCampaignImage(file) {
        if (!file)
            return null;
        const ext = (0, path_1.extname)(file.originalname) || '.png';
        const filename = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
        const dir = (0, path_1.join)(process.cwd(), 'uploads', 'campaign');
        await (0, promises_1.mkdir)(dir, { recursive: true });
        await (0, promises_1.writeFile)((0, path_1.join)(dir, filename), file.buffer);
        return filename;
    }
    parseTimeToDate(val) {
        if (!val)
            return null;
        const m = String(val).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
        if (!m)
            return null;
        const hh = m[1].padStart(2, '0');
        const mm = m[2].padStart(2, '0');
        const ss = (m[3] || '00').padStart(2, '0');
        return new Date(`1970-01-01T${hh}:${mm}:${ss}.000Z`);
    }
    formatTimeFromDate(d) {
        if (!d)
            return '';
        if (typeof d === 'string' && /^\d{2}:\d{2}/.test(d))
            return d.slice(0, 5);
        const dt = d instanceof Date ? d : new Date(d);
        if (isNaN(dt.getTime()))
            return '';
        const hh = String(dt.getUTCHours()).padStart(2, '0');
        const mm = String(dt.getUTCMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    }
    formatDateOnly(d) {
        if (!d)
            return '';
        const dt = d instanceof Date ? d : new Date(d);
        if (isNaN(dt.getTime()))
            return '';
        return dt.toISOString().slice(0, 10);
    }
    async getSystemLanguages() {
        const row = await this.prisma.business_settings.findFirst({ where: { key: 'language' } });
        try {
            const parsed = JSON.parse(row?.value || '["en"]');
            if (Array.isArray(parsed) && parsed.length)
                return parsed;
        }
        catch { }
        return ['en'];
    }
    parseJsonField(val, fallback) {
        if (val === undefined || val === null || val === '')
            return fallback;
        if (typeof val !== 'string')
            return val;
        try {
            return JSON.parse(val);
        }
        catch {
            return fallback;
        }
    }
    async upsertTranslations(type, id, translations, now) {
        if (!translations || typeof translations !== 'object')
            return;
        for (const [locale, vals] of Object.entries(translations)) {
            if (!locale || locale === 'default' || !vals)
                continue;
            for (const field of ['title', 'description']) {
                const text = String(vals[field] ?? '').trim();
                const existing = await this.prisma.translations.findFirst({
                    where: { translationable_type: type, translationable_id: id, locale, key: field },
                });
                if (existing) {
                    if (text) {
                        await this.prisma.translations.update({
                            where: { id: existing.id },
                            data: { value: text, updated_at: now },
                        });
                    }
                    else {
                        await this.prisma.translations.delete({ where: { id: existing.id } });
                    }
                }
                else if (text) {
                    await this.prisma.translations.create({
                        data: {
                            translationable_type: type,
                            translationable_id: id,
                            locale,
                            key: field,
                            value: text,
                            created_at: now,
                            updated_at: now,
                        },
                    });
                }
            }
        }
    }
    async listBasicCampaigns(moduleId, search, page = '1', limit = '25') {
        const p = Math.max(1, Number(page) || 1);
        const l = Math.min(200, Math.max(1, Number(limit) || 25));
        const where = {};
        if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId))
            where.module_id = BigInt(moduleId);
        if (search?.trim()) {
            const terms = search.trim().split(/\s+/).filter(Boolean);
            where.OR = terms.map((t) => ({ title: { contains: t, mode: 'insensitive' } }));
        }
        const [total, rows, languages] = await Promise.all([
            this.prisma.campaigns.count({ where }),
            this.prisma.campaigns.findMany({
                where,
                orderBy: { id: 'desc' },
                skip: (p - 1) * l,
                take: l,
            }),
            this.getSystemLanguages(),
        ]);
        const data = rows.map((c) => ({
            ...c,
            image_full_url: this.resolveCampaignImg(c.image),
            start_date_str: this.formatDateOnly(c.start_date),
            end_date_str: this.formatDateOnly(c.end_date),
            start_time_str: this.formatTimeFromDate(c.start_time),
            end_time_str: this.formatTimeFromDate(c.end_time),
        }));
        return { total, page: p, limit: l, languages, data };
    }
    async getBasicCampaign(id) {
        const c = await this.prisma.campaigns.findUnique({ where: { id: BigInt(id) } });
        if (!c)
            throw new common_1.BadRequestException('Campaign not found');
        const [trans, languages] = await Promise.all([
            this.prisma.translations.findMany({
                where: { translationable_type: 'App\\Models\\Campaign', translationable_id: c.id },
            }),
            this.getSystemLanguages(),
        ]);
        const translations = {};
        for (const t of trans) {
            if (!t.locale || !t.key)
                continue;
            translations[t.locale] = translations[t.locale] || {};
            if (t.key === 'title')
                translations[t.locale].title = t.value || '';
            if (t.key === 'description')
                translations[t.locale].description = t.value || '';
        }
        return {
            languages,
            data: {
                ...c,
                image_full_url: this.resolveCampaignImg(c.image),
                start_date_str: this.formatDateOnly(c.start_date),
                end_date_str: this.formatDateOnly(c.end_date),
                start_time_str: this.formatTimeFromDate(c.start_time),
                end_time_str: this.formatTimeFromDate(c.end_time),
                translations,
            },
        };
    }
    async viewBasicCampaign(id, page = '1', limit = '25') {
        const cid = BigInt(id);
        const c = await this.prisma.campaigns.findUnique({ where: { id: cid } });
        if (!c)
            throw new common_1.BadRequestException('Campaign not found');
        const p = Math.max(1, Number(page) || 1);
        const l = Math.min(100, Math.max(1, Number(limit) || 25));
        const pivotRows = await this.prisma.$queryRaw `
        SELECT campaign_id, store_id, campaign_status
        FROM campaign_store
        WHERE campaign_id = ${cid}
      `;
        const attachedIds = pivotRows.map((r) => r.store_id);
        const statusMap = new Map(pivotRows.map((r) => [String(r.store_id), r.campaign_status || 'pending']));
        const [attachedStores, allModuleStores] = await Promise.all([
            attachedIds.length
                ? this.prisma.stores.findMany({
                    where: { id: { in: attachedIds } },
                    skip: (p - 1) * l,
                    take: l,
                    orderBy: { id: 'desc' },
                })
                : Promise.resolve([]),
            this.prisma.stores.findMany({
                where: { module_id: c.module_id, status: 1 },
                orderBy: { name: 'asc' },
                select: { id: true, name: true },
            }),
        ]);
        const vendorIds = [...new Set(attachedStores.map((s) => s.vendor_id).filter(Boolean))];
        const vendors = vendorIds.length
            ? await this.prisma.vendors.findMany({
                where: { id: { in: vendorIds } },
                select: { id: true, f_name: true, l_name: true },
            })
            : [];
        const vendorMap = new Map(vendors.map((v) => [String(v.id), `${v.f_name || ''} ${v.l_name || ''}`.trim()]));
        const attachedSet = new Set(attachedIds.map((x) => String(x)));
        const stores = attachedStores.map((st) => ({
            id: st.id,
            name: st.name,
            email: st.email,
            phone: st.phone,
            logo_full_url: this.resolveStoreLogo(st.logo),
            owner_name: vendorMap.get(String(st.vendor_id)) || 'N/A',
            campaign_status: statusMap.get(String(st.id)) || 'pending',
        }));
        const available_stores = allModuleStores.filter((st) => !attachedSet.has(String(st.id)));
        const today = new Date().toISOString().slice(0, 10);
        const is_running = (!c.end_date || this.formatDateOnly(c.end_date) >= today) && c.status === 1;
        return {
            campaign: {
                ...c,
                image_full_url: this.resolveCampaignImg(c.image),
                start_date_str: this.formatDateOnly(c.start_date),
                end_date_str: this.formatDateOnly(c.end_date),
                start_time_str: this.formatTimeFromDate(c.start_time),
                end_time_str: this.formatTimeFromDate(c.end_time),
                is_running,
            },
            total: attachedIds.length,
            page: p,
            limit: l,
            stores,
            available_stores,
        };
    }
    async createBasicCampaign(body, file) {
        const title = String(body.title ?? '').trim();
        const description = String(body.description ?? '').trim();
        if (!title)
            throw new common_1.BadRequestException('Default title is required');
        if (title.length > 191)
            throw new common_1.BadRequestException('Title must not exceed 191 characters');
        if (!description)
            throw new common_1.BadRequestException('Default description is required');
        if (description.length > 1000)
            throw new common_1.BadRequestException('Description must not exceed 1000 characters');
        const dup = await this.prisma.campaigns.findFirst({ where: { title } });
        if (dup)
            throw new common_1.BadRequestException('A basic campaign with this title already exists');
        const uploaded = await this.saveCampaignImage(file);
        const imageName = uploaded || body.image;
        if (!imageName)
            throw new common_1.BadRequestException('Campaign image is required');
        const now = new Date();
        const campaign = await this.prisma.campaigns.create({
            data: {
                title,
                description,
                image: imageName,
                module_id: BigInt(body.module_id || 2),
                status: Number(body.status ?? 1),
                start_date: body.start_date ? new Date(body.start_date) : now,
                end_date: body.end_date ? new Date(body.end_date) : now,
                start_time: this.parseTimeToDate(body.start_time),
                end_time: this.parseTimeToDate(body.end_time),
                created_at: now,
                updated_at: now,
            },
        });
        const translations = this.parseJsonField(body.translations, null);
        await this.upsertTranslations('App\\Models\\Campaign', campaign.id, translations, now);
        return { message: 'Campaign created successfully!', campaign };
    }
    async updateBasicCampaign(id, body, file) {
        const title = String(body.title ?? '').trim();
        const description = String(body.description ?? '').trim();
        if (!title)
            throw new common_1.BadRequestException('Default title is required');
        if (!description)
            throw new common_1.BadRequestException('Default description is required');
        const uploaded = await this.saveCampaignImage(file);
        const now = new Date();
        const campaign = await this.prisma.campaigns.update({
            where: { id: BigInt(id) },
            data: {
                title,
                description,
                ...(uploaded ? { image: uploaded } : {}),
                ...(body.start_date ? { start_date: new Date(body.start_date) } : {}),
                ...(body.end_date ? { end_date: new Date(body.end_date) } : {}),
                ...(body.start_time !== undefined ? { start_time: this.parseTimeToDate(body.start_time) } : {}),
                ...(body.end_time !== undefined ? { end_time: this.parseTimeToDate(body.end_time) } : {}),
                updated_at: now,
            },
        });
        const translations = this.parseJsonField(body.translations, null);
        await this.upsertTranslations('App\\Models\\Campaign', campaign.id, translations, now);
        return { message: 'Campaign updated successfully!', campaign };
    }
    async toggleBasicCampaign(id, body) {
        const campaign = await this.prisma.campaigns.update({
            where: { id: BigInt(id) },
            data: { status: Number(body.status), updated_at: new Date() },
        });
        return { message: 'Campaign status updated', campaign };
    }
    async deleteBasicCampaign(id) {
        const cid = BigInt(id);
        await this.prisma.$executeRaw `DELETE FROM campaign_store WHERE campaign_id = ${cid}`;
        await this.prisma.translations.deleteMany({
            where: { translationable_type: 'App\\Models\\Campaign', translationable_id: cid },
        });
        await this.prisma.campaigns.delete({ where: { id: cid } });
        return { message: 'Campaign deleted successfully' };
    }
    async addStoreToCampaign(id, body) {
        if (!body.store_id)
            throw new common_1.BadRequestException('Please select a store');
        const cid = BigInt(id);
        const sid = BigInt(body.store_id);
        const exists = await this.prisma.$queryRaw `
      SELECT store_id FROM campaign_store WHERE campaign_id = ${cid} AND store_id = ${sid}
    `;
        if (exists.length)
            throw new common_1.BadRequestException('Store already added to this campaign');
        await this.prisma.$executeRaw `
      INSERT INTO campaign_store (campaign_id, store_id, campaign_status)
      VALUES (${cid}, ${sid}, 'confirmed')
    `;
        return { message: 'Store added to campaign' };
    }
    async confirmCampaignStore(id, storeId, body) {
        const cid = BigInt(id);
        const sid = BigInt(storeId);
        const status = body.status === 'rejected' ? 'rejected' : 'confirmed';
        await this.prisma.$executeRaw `
      UPDATE campaign_store SET campaign_status = ${status}
      WHERE campaign_id = ${cid} AND store_id = ${sid}
    `;
        return {
            message: status === 'confirmed' ? 'Store approved for campaign' : 'Store rejected for campaign',
        };
    }
    async removeStoreFromCampaign(id, storeId) {
        const cid = BigInt(id);
        const sid = BigInt(storeId);
        await this.prisma.$executeRaw `
      DELETE FROM campaign_store WHERE campaign_id = ${cid} AND store_id = ${sid}
    `;
        return { message: 'Store removed from campaign' };
    }
    async getItemCampaignFormOptions(moduleId) {
        const mid = moduleId && /^\d+$/.test(moduleId) ? BigInt(moduleId) : BigInt(2);
        const [mod, languages, stores, categories, units, attributes, addons, nutritions, allergies, genericNames,] = await Promise.all([
            this.prisma.modules.findUnique({ where: { id: mid } }),
            this.getSystemLanguages(),
            this.prisma.stores.findMany({
                where: { module_id: mid },
                orderBy: { id: 'asc' },
                select: { id: true, name: true, zone_id: true, status: true },
            }),
            this.prisma.categories.findMany({
                where: { module_id: mid },
                orderBy: { name: 'asc' },
                select: { id: true, name: true, parent_id: true, position: true },
            }),
            this.prisma.units.findMany({ orderBy: { unit: 'asc' } }),
            this.prisma.attributes.findMany({ orderBy: { name: 'asc' } }),
            this.prisma.add_ons.findMany({ where: { status: 1 }, orderBy: { name: 'asc' } }),
            this.prisma.nutritions.findMany({ orderBy: { nutrition: 'asc' } }),
            this.prisma.allergies.findMany({ orderBy: { allergy: 'asc' } }),
            this.prisma.generic_names.findMany({ orderBy: { generic_name: 'asc' } }),
        ]);
        const zoneIds = [...new Set(stores.map((s) => s.zone_id).filter((x) => x !== null))];
        const zones = zoneIds.length
            ? await this.prisma.zones.findMany({ where: { id: { in: zoneIds } }, select: { id: true, name: true } })
            : [];
        const zoneMap = new Map(zones.map((z) => [String(z.id), z.name]));
        const mType = (mod?.module_type || 'grocery').toLowerCase();
        return {
            module: {
                id: mod?.id ?? mid,
                module_name: mod?.module_name || 'Grocery',
                module_type: mType,
                show_stock: mType !== 'food',
                show_addon: mType === 'food',
                show_veg: mType === 'food',
                show_unit: mType !== 'food',
                show_nutrition_allergy: mType === 'grocery' || mType === 'food',
                show_generic: mType === 'pharmacy',
                show_food_variations: mType === 'food',
            },
            languages,
            stores: stores.map((s) => {
                const zName = s.zone_id ? zoneMap.get(String(s.zone_id)) || '' : '';
                return {
                    id: s.id,
                    name: s.name,
                    zone_name: zName,
                    display_name: zName ? `${s.name} (${zName})` : s.name,
                };
            }),
            categories: categories.filter((c) => Number(c.position) === 0 || Number(c.parent_id) === 0),
            sub_categories: categories.filter((c) => Number(c.position) > 0 || Number(c.parent_id) > 0),
            units,
            attributes,
            addons,
            nutritions: nutritions.map((n) => n.nutrition),
            allergies: allergies.map((a) => a.allergy),
            generic_names: genericNames.map((g) => g.generic_name),
        };
    }
    async listItemCampaigns(moduleId, search, page = '1', limit = '25') {
        const p = Math.max(1, Number(page) || 1);
        const l = Math.min(200, Math.max(1, Number(limit) || 25));
        const where = {};
        if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId))
            where.module_id = BigInt(moduleId);
        if (search?.trim()) {
            const terms = search.trim().split(/\s+/).filter(Boolean);
            where.OR = terms.map((t) => ({ title: { contains: t, mode: 'insensitive' } }));
        }
        const [total, rows] = await Promise.all([
            this.prisma.item_campaigns.count({ where }),
            this.prisma.item_campaigns.findMany({
                where,
                orderBy: { id: 'desc' },
                skip: (p - 1) * l,
                take: l,
            }),
        ]);
        const data = rows.map((c) => ({
            ...c,
            price: Number(c.price || 0),
            discount: Number(c.discount || 0),
            image_full_url: this.resolveCampaignImg(c.image),
            start_date_str: this.formatDateOnly(c.start_date),
            end_date_str: this.formatDateOnly(c.end_date),
            start_time_str: this.formatTimeFromDate(c.start_time),
            end_time_str: this.formatTimeFromDate(c.end_time),
        }));
        return { total, page: p, limit: l, data };
    }
    async getItemCampaign(id) {
        const cid = BigInt(id);
        const c = await this.prisma.item_campaigns.findUnique({ where: { id: cid } });
        if (!c)
            throw new common_1.BadRequestException('Item campaign not found');
        const [trans, nutLinks, allLinks, genLinks, store, mod] = await Promise.all([
            this.prisma.translations.findMany({
                where: { translationable_type: 'App\\Models\\ItemCampaign', translationable_id: cid },
            }),
            this.prisma.item_campaign_nutrition.findMany({ where: { item_campaign_id: cid } }),
            this.prisma.allergy_item_campaign.findMany({ where: { item_campaign_id: cid } }),
            this.prisma.item_campaign_generic_names.findMany({ where: { item_campaign_id: cid } }),
            this.prisma.stores.findUnique({ where: { id: c.store_id }, select: { id: true, name: true, logo: true } }),
            this.prisma.modules.findUnique({ where: { id: c.module_id } }),
        ]);
        const [nutRows, allRows, genRows] = await Promise.all([
            nutLinks.length
                ? this.prisma.nutritions.findMany({ where: { id: { in: nutLinks.map((x) => x.nutrition_id) } } })
                : Promise.resolve([]),
            allLinks.length
                ? this.prisma.allergies.findMany({ where: { id: { in: allLinks.map((x) => x.allergy_id) } } })
                : Promise.resolve([]),
            genLinks.length
                ? this.prisma.generic_names.findMany({ where: { id: { in: genLinks.map((x) => x.generic_name_id) } } })
                : Promise.resolve([]),
        ]);
        const translations = {};
        for (const t of trans) {
            if (!t.locale || !t.key)
                continue;
            translations[t.locale] = translations[t.locale] || {};
            if (t.key === 'title')
                translations[t.locale].title = t.value || '';
            if (t.key === 'description')
                translations[t.locale].description = t.value || '';
        }
        const catIds = this.parseJsonField(c.category_ids, []);
        const parentCat = catIds.find((x) => Number(x.position) === 1)?.id ?? c.category_id ?? '';
        const subCat = catIds.find((x) => Number(x.position) === 2)?.id ?? '';
        return {
            data: {
                ...c,
                price: Number(c.price || 0),
                tax: Number(c.tax || 0),
                discount: Number(c.discount || 0),
                image_full_url: this.resolveCampaignImg(c.image),
                start_date_str: this.formatDateOnly(c.start_date),
                end_date_str: this.formatDateOnly(c.end_date),
                start_time_str: this.formatTimeFromDate(c.start_time),
                end_time_str: this.formatTimeFromDate(c.end_time),
                parent_category_id: parentCat ? String(parentCat) : '',
                sub_category_id: subCat ? String(subCat) : '',
                add_ons_parsed: this.parseJsonField(c.add_ons, []).map(String),
                attributes_parsed: this.parseJsonField(c.attributes, []).map(String),
                choice_options_parsed: this.parseJsonField(c.choice_options, []),
                variations_parsed: this.parseJsonField(c.variations, []),
                food_variations_parsed: this.parseJsonField(c.food_variations, []),
                nutritions: nutRows.map((n) => n.nutrition),
                allergies: allRows.map((a) => a.allergy),
                generic_name: genRows[0]?.generic_name || '',
                translations,
                store: store ? { ...store, logo_full_url: this.resolveStoreLogo(store.logo) } : null,
                module: mod,
            },
        };
    }
    async viewItemCampaign(id, page = '1', limit = '25') {
        const { data: campaign } = await this.getItemCampaign(id);
        const cid = BigInt(id);
        const p = Math.max(1, Number(page) || 1);
        const l = Math.min(100, Math.max(1, Number(limit) || 25));
        const addonIds = (campaign.add_ons_parsed || [])
            .filter((x) => /^\d+$/.test(x))
            .map((x) => BigInt(x));
        const [addonsList, totalOrders, orderDetails] = await Promise.all([
            addonIds.length
                ? this.prisma.add_ons.findMany({ where: { id: { in: addonIds } } })
                : Promise.resolve([]),
            this.prisma.order_details.count({ where: { item_campaign_id: cid } }),
            this.prisma.order_details.findMany({
                where: { item_campaign_id: cid },
                orderBy: { id: 'desc' },
                skip: (p - 1) * l,
                take: l,
            }),
        ]);
        const orderIds = [...new Set(orderDetails.map((od) => od.order_id).filter((x) => x !== null))];
        const orders = orderIds.length
            ? await this.prisma.orders.findMany({ where: { id: { in: orderIds } } })
            : [];
        const userIds = [...new Set(orders.map((o) => o.user_id).filter((x) => x !== null))];
        const storeIds = [...new Set(orders.map((o) => o.store_id).filter((x) => x !== null))];
        const [users, stores] = await Promise.all([
            userIds.length
                ? this.prisma.users.findMany({
                    where: { id: { in: userIds } },
                    select: { id: true, f_name: true, l_name: true },
                })
                : Promise.resolve([]),
            storeIds.length
                ? this.prisma.stores.findMany({ where: { id: { in: storeIds } }, select: { id: true, name: true } })
                : Promise.resolve([]),
        ]);
        const orderMap = new Map(orders.map((o) => [String(o.id), o]));
        const userMap = new Map(users.map((u) => [String(u.id), `${u.f_name || ''} ${u.l_name || ''}`.trim()]));
        const storeMap = new Map(stores.map((s) => [String(s.id), s.name]));
        const price = Number(campaign.price || 0);
        const discountAmount = campaign.discount_type === 'percent' ? (price / 100) * Number(campaign.discount || 0) : Number(campaign.discount || 0);
        const taxAmount = campaign.tax_type === 'percent' ? (price / 100) * Number(campaign.tax || 0) : Number(campaign.tax || 0);
        const mappedOrders = orderDetails
            .map((od) => {
            const ord = od.order_id ? orderMap.get(String(od.order_id)) : null;
            if (!ord)
                return null;
            return {
                order_id: ord.id,
                created_at: ord.created_at,
                user_id: ord.user_id,
                customer_name: ord.user_id ? userMap.get(String(ord.user_id)) || null : null,
                store_name: ord.store_id ? storeMap.get(String(ord.store_id)) || 'Store deleted!' : 'Store deleted!',
                payment_status: ord.payment_status,
                order_amount: Number(ord.order_amount || 0),
                order_status: ord.order_status,
            };
        })
            .filter(Boolean);
        return {
            campaign: {
                ...campaign,
                addons_list: addonsList.map((a) => ({ id: a.id, name: a.name, price: Number(a.price || 0) })),
                discount_amount: discountAmount,
                tax_amount: taxAmount,
            },
            total_orders: totalOrders,
            page: p,
            limit: l,
            orders: mappedOrders,
        };
    }
    async syncItemCampaignMetadata(campaignId, nutritions, allergies, genericName, now) {
        await this.prisma.item_campaign_nutrition.deleteMany({ where: { item_campaign_id: campaignId } });
        for (const raw of nutritions) {
            const val = String(raw || '').trim();
            if (!val)
                continue;
            let row = await this.prisma.nutritions.findFirst({ where: { nutrition: val } });
            if (!row)
                row = await this.prisma.nutritions.create({ data: { nutrition: val, created_at: now, updated_at: now } });
            await this.prisma.item_campaign_nutrition.create({ data: { item_campaign_id: campaignId, nutrition_id: row.id } });
        }
        await this.prisma.allergy_item_campaign.deleteMany({ where: { item_campaign_id: campaignId } });
        for (const raw of allergies) {
            const val = String(raw || '').trim();
            if (!val)
                continue;
            let row = await this.prisma.allergies.findFirst({ where: { allergy: val } });
            if (!row)
                row = await this.prisma.allergies.create({ data: { allergy: val, created_at: now, updated_at: now } });
            await this.prisma.allergy_item_campaign.create({ data: { item_campaign_id: campaignId, allergy_id: row.id } });
        }
        await this.prisma.item_campaign_generic_names.deleteMany({ where: { item_campaign_id: campaignId } });
        const gVal = String(genericName || '').trim();
        if (gVal) {
            let row = await this.prisma.generic_names.findFirst({ where: { generic_name: gVal } });
            if (!row)
                row = await this.prisma.generic_names.create({ data: { generic_name: gVal, created_at: now, updated_at: now } });
            await this.prisma.item_campaign_generic_names.create({ data: { item_campaign_id: campaignId, generic_name_id: row.id } });
        }
    }
    async createItemCampaign(body, file) {
        const title = String(body.title ?? '').trim();
        const description = String(body.description ?? '').trim();
        if (!title)
            throw new common_1.BadRequestException('Default title is required');
        if (!description)
            throw new common_1.BadRequestException('Default description is required');
        if (!body.store_id)
            throw new common_1.BadRequestException('Please select a store');
        if (!body.category_id)
            throw new common_1.BadRequestException('Please select a category');
        if (!body.start_date || !body.end_date)
            throw new common_1.BadRequestException('Start date and end date are required');
        if (!body.start_time || !body.end_time)
            throw new common_1.BadRequestException('Start time and end time are required');
        const price = Number(body.price || 0);
        const discount = Number(body.discount || 0);
        const discountType = body.discount_type || 'percent';
        if (price <= 0)
            throw new common_1.BadRequestException('Price must be greater than 0');
        const disAmt = discountType === 'percent' ? (price / 100) * discount : discount;
        if (disAmt >= price)
            throw new common_1.BadRequestException('Discount can not be more than or equal to price!');
        const dup = await this.prisma.item_campaigns.findFirst({ where: { title } });
        if (dup)
            throw new common_1.BadRequestException('An item campaign with this title already exists');
        const uploaded = await this.saveCampaignImage(file);
        const imageName = uploaded || body.image;
        if (!imageName)
            throw new common_1.BadRequestException('Item image is required');
        const catArr = [];
        if (body.category_id)
            catArr.push({ id: String(body.category_id), position: 1 });
        if (body.sub_category_id)
            catArr.push({ id: String(body.sub_category_id), position: 2 });
        const now = new Date();
        const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now()}`;
        const campaign = await this.prisma.item_campaigns.create({
            data: {
                title,
                description,
                image: imageName,
                admin_id: BigInt(1),
                store_id: BigInt(body.store_id),
                module_id: BigInt(body.module_id || 2),
                category_id: BigInt(body.sub_category_id || body.category_id),
                category_ids: JSON.stringify(catArr),
                price,
                tax: Number(body.tax || 0),
                tax_type: 'percent',
                discount,
                discount_type: discountType,
                veg: Number(body.veg ?? 0),
                unit_id: body.unit_id && /^\d+$/.test(String(body.unit_id)) ? BigInt(body.unit_id) : null,
                stock: body.current_stock !== undefined && body.current_stock !== '' ? Number(body.current_stock) : 0,
                maximum_cart_quantity: body.maximum_cart_quantity !== undefined && body.maximum_cart_quantity !== ''
                    ? Number(body.maximum_cart_quantity)
                    : null,
                add_ons: JSON.stringify(this.parseJsonField(body.addon_ids, [])),
                attributes: JSON.stringify(this.parseJsonField(body.attribute_id, [])),
                choice_options: JSON.stringify(this.parseJsonField(body.choice_options, [])),
                variations: JSON.stringify(this.parseJsonField(body.variations, [])),
                food_variations: JSON.stringify(this.parseJsonField(body.food_variations, [])),
                start_date: new Date(body.start_date),
                end_date: new Date(body.end_date),
                start_time: this.parseTimeToDate(body.start_time),
                end_time: this.parseTimeToDate(body.end_time),
                slug,
                status: 1,
                created_at: now,
                updated_at: now,
            },
        });
        await this.syncItemCampaignMetadata(campaign.id, this.parseJsonField(body.nutritions, []), this.parseJsonField(body.allergies, []), body.generic_name || '', now);
        await this.upsertTranslations('App\\Models\\ItemCampaign', campaign.id, this.parseJsonField(body.translations, null), now);
        return { message: 'Campaign uploaded successfully!', campaign };
    }
    async updateItemCampaign(id, body, file) {
        const title = String(body.title ?? '').trim();
        const description = String(body.description ?? '').trim();
        if (!title)
            throw new common_1.BadRequestException('Default title is required');
        if (!description)
            throw new common_1.BadRequestException('Default description is required');
        if (!body.category_id)
            throw new common_1.BadRequestException('Please select a category');
        const price = Number(body.price || 0);
        const discount = Number(body.discount || 0);
        const discountType = body.discount_type || 'percent';
        if (price <= 0)
            throw new common_1.BadRequestException('Price must be greater than 0');
        const disAmt = discountType === 'percent' ? (price / 100) * discount : discount;
        if (disAmt >= price)
            throw new common_1.BadRequestException('Discount can not be more than or equal to price!');
        const uploaded = await this.saveCampaignImage(file);
        const catArr = [];
        if (body.category_id)
            catArr.push({ id: String(body.category_id), position: 1 });
        if (body.sub_category_id)
            catArr.push({ id: String(body.sub_category_id), position: 2 });
        const now = new Date();
        const campaign = await this.prisma.item_campaigns.update({
            where: { id: BigInt(id) },
            data: {
                title,
                description,
                ...(uploaded ? { image: uploaded } : {}),
                category_id: BigInt(body.sub_category_id || body.category_id),
                category_ids: JSON.stringify(catArr),
                price,
                discount,
                discount_type: discountType,
                veg: Number(body.veg ?? 0),
                unit_id: body.unit_id && /^\d+$/.test(String(body.unit_id)) ? BigInt(body.unit_id) : null,
                stock: body.current_stock !== undefined && body.current_stock !== '' ? Number(body.current_stock) : 0,
                maximum_cart_quantity: body.maximum_cart_quantity !== undefined && body.maximum_cart_quantity !== ''
                    ? Number(body.maximum_cart_quantity)
                    : null,
                add_ons: JSON.stringify(this.parseJsonField(body.addon_ids, [])),
                attributes: JSON.stringify(this.parseJsonField(body.attribute_id, [])),
                choice_options: JSON.stringify(this.parseJsonField(body.choice_options, [])),
                variations: JSON.stringify(this.parseJsonField(body.variations, [])),
                food_variations: JSON.stringify(this.parseJsonField(body.food_variations, [])),
                ...(body.start_date ? { start_date: new Date(body.start_date) } : {}),
                ...(body.end_date ? { end_date: new Date(body.end_date) } : {}),
                ...(body.start_time !== undefined ? { start_time: this.parseTimeToDate(body.start_time) } : {}),
                ...(body.end_time !== undefined ? { end_time: this.parseTimeToDate(body.end_time) } : {}),
                updated_at: now,
            },
        });
        await this.syncItemCampaignMetadata(campaign.id, this.parseJsonField(body.nutritions, []), this.parseJsonField(body.allergies, []), body.generic_name || '', now);
        await this.upsertTranslations('App\\Models\\ItemCampaign', campaign.id, this.parseJsonField(body.translations, null), now);
        return { message: 'Campaign updated successfully!', campaign };
    }
    async toggleItemCampaign(id, body) {
        const campaign = await this.prisma.item_campaigns.update({
            where: { id: BigInt(id) },
            data: { status: Number(body.status), updated_at: new Date() },
        });
        return { message: 'Campaign status updated', campaign };
    }
    async deleteItemCampaign(id) {
        const cid = BigInt(id);
        await Promise.all([
            this.prisma.translations.deleteMany({
                where: { translationable_type: 'App\\Models\\ItemCampaign', translationable_id: cid },
            }),
            this.prisma.item_campaign_nutrition.deleteMany({ where: { item_campaign_id: cid } }),
            this.prisma.allergy_item_campaign.deleteMany({ where: { item_campaign_id: cid } }),
            this.prisma.item_campaign_generic_names.deleteMany({ where: { item_campaign_id: cid } }),
        ]);
        await this.prisma.item_campaigns.delete({ where: { id: cid } });
        return { message: 'Campaign deleted successfully' };
    }
    async listItemReviews(limit = '50') {
        const rows = await this.prisma.reviews.findMany({
            take: Math.min(Number(limit) || 50, 200),
            orderBy: { id: 'desc' },
        });
        const itemIds = [...new Set(rows.map((r) => r.item_id))];
        const userIds = [...new Set(rows.map((r) => r.user_id))];
        const [items, users] = await Promise.all([
            itemIds.length ? this.prisma.items.findMany({ where: { id: { in: itemIds } }, select: { id: true, name: true, image: true } }) : [],
            userIds.length ? this.prisma.users.findMany({ where: { id: { in: userIds } }, select: { id: true, f_name: true, l_name: true, phone: true } }) : [],
        ]);
        const itemMap = new Map(items.map((i) => [String(i.id), i]));
        const userMap = new Map(users.map((u) => [String(u.id), u]));
        const data = rows.map((r) => {
            const it = itemMap.get(String(r.item_id));
            const u = userMap.get(String(r.user_id));
            return {
                ...r,
                item_name: it?.name || `Item #${r.item_id}`,
                item_image: it?.image || null,
                customer_name: u ? `${u.f_name || ''} ${u.l_name || ''}`.trim() : 'Customer not found',
            };
        });
        return { total: data.length, data };
    }
    async toggleReviewStatus(id, body) {
        const review = await this.prisma.reviews.update({
            where: { id: BigInt(id) },
            data: { status: Number(body.status), updated_at: new Date() },
        });
        return { message: 'Review status updated', review };
    }
    async reportSummary() {
        const [txAgg, expAgg, withdrawAgg, orderCount, txCount, expCount] = await Promise.all([
            this.prisma.order_transactions.aggregate({
                _sum: { order_amount: true, store_amount: true, admin_commission: true, delivery_charge: true, tax: true },
            }),
            this.prisma.expenses.aggregate({ _sum: { amount: true } }),
            this.prisma.withdraw_requests.aggregate({ _sum: { amount: true } }),
            this.prisma.orders.count(),
            this.prisma.order_transactions.count(),
            this.prisma.expenses.count(),
        ]);
        return {
            total_orders: orderCount,
            total_transactions: txCount,
            total_expenses_count: expCount,
            gross_order_amount: Number(txAgg._sum.order_amount ?? 0),
            store_earnings: Number(txAgg._sum.store_amount ?? 0),
            admin_commission: Number(txAgg._sum.admin_commission ?? 0),
            delivery_charges: Number(txAgg._sum.delivery_charge ?? 0),
            total_tax: Number(txAgg._sum.tax ?? 0),
            total_expenses: Number(expAgg._sum.amount ?? 0),
            total_withdrawals: Number(withdrawAgg._sum.amount ?? 0),
        };
    }
    async reportTransactions(limit = '50') {
        const data = await this.prisma.order_transactions.findMany({
            take: Math.min(Number(limit) || 50, 200),
            orderBy: { id: 'desc' },
        });
        return { total: data.length, data };
    }
    async reportExpenses(limit = '50') {
        const data = await this.prisma.expenses.findMany({
            take: Math.min(Number(limit) || 50, 200),
            orderBy: { id: 'desc' },
        });
        return { total: data.length, data };
    }
    async getBusinessSettings(search) {
        const where = search ? { key: { contains: search, mode: 'insensitive' } } : {};
        const data = await this.prisma.business_settings.findMany({
            where,
            orderBy: { key: 'asc' },
        });
        return { total: data.length, data };
    }
    async updateBusinessSetting(body) {
        const existing = await this.prisma.business_settings.findFirst({ where: { key: body.key } });
        const now = new Date();
        const setting = existing
            ? await this.prisma.business_settings.update({
                where: { id: existing.id },
                data: { value: body.value, updated_at: now },
            })
            : await this.prisma.business_settings.create({
                data: { key: body.key, value: body.value, created_at: now, updated_at: now },
            });
        return { message: 'Business setting saved', setting };
    }
    async bulkUpdateBusinessSettings(body) {
        const now = new Date();
        for (const [key, rawVal] of Object.entries(body || {})) {
            const value = typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
            const existing = await this.prisma.business_settings.findFirst({ where: { key } });
            if (existing) {
                await this.prisma.business_settings.update({ where: { id: existing.id }, data: { value, updated_at: now } });
            }
            else {
                await this.prisma.business_settings.create({ data: { key, value, created_at: now, updated_at: now } });
            }
        }
        return { message: 'Business information updated successfully' };
    }
    async listConversations(search) {
        const [convs, infos, msgs] = await Promise.all([
            this.prisma.conversations.findMany({
                where: { OR: [{ sender_type: 'admin' }, { receiver_type: 'admin' }] },
                orderBy: { last_message_time: 'desc' },
                take: 100,
            }),
            this.prisma.user_infos.findMany(),
            this.prisma.messages.findMany({ select: { id: true, message: true, created_at: true } }),
        ]);
        const infoMap = new Map(infos.map((u) => [String(u.id), u]));
        const msgMap = new Map(msgs.map((m) => [String(m.id), m]));
        let data = convs.map((c) => {
            const peerId = c.sender_type === 'admin' ? c.receiver_id : c.sender_id;
            const peer = infoMap.get(String(peerId));
            const lastMsg = c.last_message_id ? msgMap.get(String(c.last_message_id)) : null;
            return {
                id: c.id,
                peer_id: peerId,
                peer_name: peer ? `${peer.f_name || ''} ${peer.l_name || ''}`.trim() || peer.phone || 'User' : 'User',
                peer_phone: peer?.phone || '',
                peer_image: peer?.image || null,
                last_message: lastMsg?.message || '',
                last_message_time: c.last_message_time || c.updated_at,
                unread: c.unread_message_count || 0,
            };
        });
        if (search) {
            const q = search.toLowerCase();
            data = data.filter((d) => d.peer_name.toLowerCase().includes(q) || d.peer_phone.toLowerCase().includes(q));
        }
        return { total: data.length, data };
    }
    async getConversationMessages(id) {
        const conv = await this.prisma.conversations.findUnique({ where: { id: BigInt(id) } });
        const peerId = conv?.sender_type === 'admin' ? conv.receiver_id : conv?.sender_id;
        const rows = await this.prisma.messages.findMany({
            where: { conversation_id: BigInt(id) },
            orderBy: { id: 'asc' },
        });
        const data = rows.map((m) => ({
            ...m,
            is_admin: peerId !== undefined && peerId !== null ? String(m.sender_id) !== String(peerId) : false,
        }));
        return { total: data.length, data };
    }
    async sendConversationMessage(id, message) {
        if (!message?.trim())
            return { message: 'Empty message ignored' };
        const adminInfo = await this.prisma.user_infos.findFirst({ where: { admin_id: { not: null } } });
        const adminInfoId = adminInfo?.id ?? BigInt(0);
        const now = new Date();
        const created = await this.prisma.messages.create({
            data: {
                conversation_id: BigInt(id),
                sender_id: adminInfoId,
                message: message.trim(),
                is_seen: 1,
                created_at: now,
                updated_at: now,
            },
        });
        await this.prisma.conversations.update({
            where: { id: BigInt(id) },
            data: { last_message_id: created.id, last_message_time: now, updated_at: now },
        });
        return { message: 'Sent', data: { ...created, is_admin: true } };
    }
    async listAddons(search, storeId) {
        const where = {};
        if (search)
            where.name = { contains: search, mode: 'insensitive' };
        if (storeId && storeId !== 'all' && /^\d+$/.test(storeId))
            where.store_id = BigInt(storeId);
        const [rows, stores] = await Promise.all([
            this.prisma.add_ons.findMany({ where, orderBy: { id: 'desc' }, take: 200 }),
            this.prisma.stores.findMany({ select: { id: true, name: true } }),
        ]);
        const storeMap = new Map(stores.map((s) => [String(s.id), s.name]));
        return {
            total: rows.length,
            data: rows.map((a) => ({ ...a, price: Number(a.price || 0), store_name: storeMap.get(String(a.store_id)) || '-' })),
        };
    }
    async createAddon(b) {
        const now = new Date();
        const created = await this.prisma.add_ons.create({
            data: {
                name: b.name,
                price: Number(b.price || 0),
                store_id: BigInt(b.store_id || 1),
                status: 1,
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'Addon created', data: created };
    }
    async updateAddon(id, b) {
        const updated = await this.prisma.add_ons.update({
            where: { id: BigInt(id) },
            data: {
                ...(b.name !== undefined ? { name: b.name } : {}),
                ...(b.price !== undefined ? { price: Number(b.price) } : {}),
                ...(b.store_id ? { store_id: BigInt(b.store_id) } : {}),
                updated_at: new Date(),
            },
        });
        return { message: 'Addon updated', data: updated };
    }
    async toggleAddonStatus(id, b) {
        const updated = await this.prisma.add_ons.update({
            where: { id: BigInt(id) },
            data: { status: Number(b.status), updated_at: new Date() },
        });
        return { message: 'Addon status updated', data: updated };
    }
    async deleteAddon(id) {
        await this.prisma.add_ons.delete({ where: { id: BigInt(id) } });
        return { message: 'Addon deleted' };
    }
    async listCommonConditions(search) {
        const where = search ? { name: { contains: search, mode: 'insensitive' } } : {};
        const data = await this.prisma.common_conditions.findMany({ where, orderBy: { id: 'desc' } });
        return { total: data.length, data };
    }
    async createCommonCondition(b) {
        const now = new Date();
        const created = await this.prisma.common_conditions.create({
            data: {
                name: b.name,
                slug: String(b.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                status: 1,
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'Common condition created', data: created };
    }
    async updateCommonCondition(id, b) {
        const updated = await this.prisma.common_conditions.update({
            where: { id: BigInt(id) },
            data: {
                name: b.name,
                slug: String(b.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                updated_at: new Date(),
            },
        });
        return { message: 'Common condition updated', data: updated };
    }
    async toggleCommonCondition(id, b) {
        const updated = await this.prisma.common_conditions.update({
            where: { id: BigInt(id) },
            data: { status: Number(b.status), updated_at: new Date() },
        });
        return { message: 'Status updated', data: updated };
    }
    async deleteCommonCondition(id) {
        await this.prisma.common_conditions.delete({ where: { id: BigInt(id) } });
        return { message: 'Common condition deleted' };
    }
    async listParcelCategories(search) {
        const where = search ? { name: { contains: search, mode: 'insensitive' } } : {};
        const data = await this.prisma.parcel_categories.findMany({ where, orderBy: { id: 'desc' } });
        return { total: data.length, data };
    }
    async createParcelCategory(b) {
        const now = new Date();
        const parcelMod = await this.prisma.modules.findFirst({ where: { module_type: 'parcel' } });
        const moduleId = b.module_id ? BigInt(b.module_id) : parcelMod?.id ?? BigInt(1);
        const created = await this.prisma.parcel_categories.create({
            data: {
                name: b.name,
                description: b.description || '',
                module_id: moduleId,
                parcel_per_km_shipping_charge: Number(b.parcel_per_km_shipping_charge || 0),
                parcel_minimum_shipping_charge: Number(b.parcel_minimum_shipping_charge || 0),
                status: 1,
                created_at: now,
                updated_at: now,
            },
        });
        return { message: 'Parcel category created', data: created };
    }
    async updateParcelCategory(id, b) {
        const updated = await this.prisma.parcel_categories.update({
            where: { id: BigInt(id) },
            data: {
                ...(b.name !== undefined ? { name: b.name } : {}),
                ...(b.description !== undefined ? { description: b.description } : {}),
                ...(b.parcel_per_km_shipping_charge !== undefined
                    ? { parcel_per_km_shipping_charge: Number(b.parcel_per_km_shipping_charge) }
                    : {}),
                ...(b.parcel_minimum_shipping_charge !== undefined
                    ? { parcel_minimum_shipping_charge: Number(b.parcel_minimum_shipping_charge) }
                    : {}),
                updated_at: new Date(),
            },
        });
        return { message: 'Parcel category updated', data: updated };
    }
    async toggleParcelCategory(id, b) {
        const updated = await this.prisma.parcel_categories.update({
            where: { id: BigInt(id) },
            data: { status: Number(b.status), updated_at: new Date() },
        });
        return { message: 'Status updated', data: updated };
    }
    async deleteParcelCategory(id) {
        await this.prisma.parcel_categories.delete({ where: { id: BigInt(id) } });
        return { message: 'Parcel category deleted' };
    }
    async getParcelSettings() {
        const keys = [
            'parcel_per_km_shipping_charge',
            'parcel_minimum_shipping_charge',
            'parcel_commission_dm',
            'parcel_cancellation_status',
            'parcel_return_time_fee_status',
        ];
        const rows = await this.prisma.business_settings.findMany({ where: { key: { in: keys } } });
        const map = {};
        for (const r of rows)
            if (r.key)
                map[r.key] = r.value || '';
        return { data: map };
    }
    async saveParcelSettings(body) {
        return this.bulkUpdateBusinessSettings(body);
    }
    async listItemApprovals(search, filter = 'all', moduleId) {
        const where = {};
        if (moduleId && moduleId !== 'all' && /^\d+$/.test(moduleId))
            where.module_id = BigInt(moduleId);
        if (search)
            where.name = { contains: search, mode: 'insensitive' };
        if (filter === 'pending')
            where.is_rejected = 0;
        else if (filter === 'rejected')
            where.is_rejected = 1;
        const [rows, stores, cats] = await Promise.all([
            this.prisma.temp_products.findMany({ where, orderBy: { id: 'desc' }, take: 200 }),
            this.prisma.stores.findMany({ select: { id: true, name: true } }),
            this.prisma.categories.findMany({ select: { id: true, name: true } }),
        ]);
        const sMap = new Map(stores.map((s) => [String(s.id), s.name]));
        const cMap = new Map(cats.map((c) => [String(c.id), c.name]));
        return {
            total: rows.length,
            data: rows.map((p) => ({
                ...p,
                price: Number(p.price || 0),
                store_name: sMap.get(String(p.store_id)) || `Store #${p.store_id}`,
                category_name: p.category_id ? cMap.get(String(p.category_id)) || '-' : '-',
            })),
        };
    }
    async approveTempItem(id) {
        const temp = await this.prisma.temp_products.findUnique({ where: { id: BigInt(id) } });
        if (!temp)
            return { message: 'Request not found' };
        const now = new Date();
        const item = await this.prisma.items.create({
            data: {
                name: temp.name || 'Item',
                description: temp.description || '',
                image: temp.image || 'def.png',
                store_id: temp.store_id,
                module_id: temp.module_id,
                category_id: temp.category_id,
                unit_id: temp.unit_id,
                price: Number(temp.price || 0),
                tax: Number(temp.tax || 0),
                tax_type: temp.tax_type || 'percent',
                discount: Number(temp.discount || 0),
                discount_type: temp.discount_type || 'percent',
                stock: temp.stock ?? 100,
                veg: temp.veg ?? 0,
                status: 1,
                created_at: now,
                updated_at: now,
            },
        });
        await this.prisma.temp_products.delete({ where: { id: temp.id } });
        return { message: 'Item approved and published!', item };
    }
    async denyTempItem(id, body) {
        const updated = await this.prisma.temp_products.update({
            where: { id: BigInt(id) },
            data: { is_rejected: 1, note: body?.note || 'Rejected by admin', updated_at: new Date() },
        });
        return { message: 'Item request rejected', data: updated };
    }
    async deleteTempItem(id) {
        await this.prisma.temp_products.delete({ where: { id: BigInt(id) } });
        return { message: 'Request deleted' };
    }
};
exports.AdminExtrasController = AdminExtrasController;
__decorate([
    (0, common_1.Get)('dispatch/overview'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "dispatchOverview", null);
__decorate([
    (0, common_1.Get)('dispatch/list/:moduleId/:type'),
    __param(0, (0, common_1.Param)('moduleId')),
    __param(1, (0, common_1.Param)('type')),
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "dispatchList", null);
__decorate([
    (0, common_1.Get)('transactions/store/withdraw-list'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "storeWithdrawList", null);
__decorate([
    (0, common_1.Get)('users-overview'),
    __param(0, (0, common_1.Query)('zone_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "usersOverview", null);
__decorate([
    (0, common_1.Get)('delivery-man/list'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listDeliveryMen", null);
__decorate([
    (0, common_1.Post)('delivery-man/store'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "createDeliveryMan", null);
__decorate([
    (0, common_1.Patch)('delivery-man/status/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "toggleDeliveryManStatus", null);
__decorate([
    (0, common_1.Delete)('delivery-man/delete/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "deleteDeliveryMan", null);
__decorate([
    (0, common_1.Get)('campaign/basic'),
    __param(0, (0, common_1.Query)('module_id')),
    __param(1, (0, common_1.Query)('search')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listBasicCampaigns", null);
__decorate([
    (0, common_1.Get)('campaign/basic/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "getBasicCampaign", null);
__decorate([
    (0, common_1.Get)('campaign/basic/:id/view'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "viewBasicCampaign", null);
__decorate([
    (0, common_1.Post)('campaign/basic'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('image')),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "createBasicCampaign", null);
__decorate([
    (0, common_1.Put)('campaign/basic/:id'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('image')),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "updateBasicCampaign", null);
__decorate([
    (0, common_1.Patch)('campaign/basic/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "toggleBasicCampaign", null);
__decorate([
    (0, common_1.Delete)('campaign/basic/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "deleteBasicCampaign", null);
__decorate([
    (0, common_1.Post)('campaign/basic/:id/add-store'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "addStoreToCampaign", null);
__decorate([
    (0, common_1.Patch)('campaign/basic/:id/store-confirmation/:storeId'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Param)('storeId')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "confirmCampaignStore", null);
__decorate([
    (0, common_1.Delete)('campaign/basic/:id/remove-store/:storeId'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Param)('storeId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "removeStoreFromCampaign", null);
__decorate([
    (0, common_1.Get)('campaign/item/form-options'),
    __param(0, (0, common_1.Query)('module_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "getItemCampaignFormOptions", null);
__decorate([
    (0, common_1.Get)('campaign/item'),
    __param(0, (0, common_1.Query)('module_id')),
    __param(1, (0, common_1.Query)('search')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listItemCampaigns", null);
__decorate([
    (0, common_1.Get)('campaign/item/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "getItemCampaign", null);
__decorate([
    (0, common_1.Get)('campaign/item/:id/view'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "viewItemCampaign", null);
__decorate([
    (0, common_1.Post)('campaign/item'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('image')),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "createItemCampaign", null);
__decorate([
    (0, common_1.Put)('campaign/item/:id'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('image')),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "updateItemCampaign", null);
__decorate([
    (0, common_1.Patch)('campaign/item/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "toggleItemCampaign", null);
__decorate([
    (0, common_1.Delete)('campaign/item/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "deleteItemCampaign", null);
__decorate([
    (0, common_1.Get)('reviews/items'),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listItemReviews", null);
__decorate([
    (0, common_1.Patch)('reviews/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "toggleReviewStatus", null);
__decorate([
    (0, common_1.Get)('report/summary'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "reportSummary", null);
__decorate([
    (0, common_1.Get)('report/transactions'),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "reportTransactions", null);
__decorate([
    (0, common_1.Get)('report/expenses'),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "reportExpenses", null);
__decorate([
    (0, common_1.Get)('business-settings'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "getBusinessSettings", null);
__decorate([
    (0, common_1.Put)('business-settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "updateBusinessSetting", null);
__decorate([
    (0, common_1.Post)('business-settings/bulk'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "bulkUpdateBusinessSettings", null);
__decorate([
    (0, common_1.Get)('messages/conversations'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listConversations", null);
__decorate([
    (0, common_1.Get)('messages/conversations/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "getConversationMessages", null);
__decorate([
    (0, common_1.Post)('messages/conversations/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('message')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "sendConversationMessage", null);
__decorate([
    (0, common_1.Get)('addon/list'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('store_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listAddons", null);
__decorate([
    (0, common_1.Post)('addon/store'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "createAddon", null);
__decorate([
    (0, common_1.Put)('addon/update/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "updateAddon", null);
__decorate([
    (0, common_1.Patch)('addon/status/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "toggleAddonStatus", null);
__decorate([
    (0, common_1.Delete)('addon/delete/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "deleteAddon", null);
__decorate([
    (0, common_1.Get)('common-condition/list'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listCommonConditions", null);
__decorate([
    (0, common_1.Post)('common-condition/store'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "createCommonCondition", null);
__decorate([
    (0, common_1.Put)('common-condition/update/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "updateCommonCondition", null);
__decorate([
    (0, common_1.Patch)('common-condition/status/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "toggleCommonCondition", null);
__decorate([
    (0, common_1.Delete)('common-condition/delete/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "deleteCommonCondition", null);
__decorate([
    (0, common_1.Get)('parcel/category'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listParcelCategories", null);
__decorate([
    (0, common_1.Post)('parcel/category'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "createParcelCategory", null);
__decorate([
    (0, common_1.Put)('parcel/category/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "updateParcelCategory", null);
__decorate([
    (0, common_1.Patch)('parcel/category/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "toggleParcelCategory", null);
__decorate([
    (0, common_1.Delete)('parcel/category/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "deleteParcelCategory", null);
__decorate([
    (0, common_1.Get)('parcel/settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "getParcelSettings", null);
__decorate([
    (0, common_1.Post)('parcel/settings'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "saveParcelSettings", null);
__decorate([
    (0, common_1.Get)('item/approval-list'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('filter')),
    __param(2, (0, common_1.Query)('module_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "listItemApprovals", null);
__decorate([
    (0, common_1.Post)('item/approve/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "approveTempItem", null);
__decorate([
    (0, common_1.Post)('item/deny/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "denyTempItem", null);
__decorate([
    (0, common_1.Delete)('item/approval/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminExtrasController.prototype, "deleteTempItem", null);
exports.AdminExtrasController = AdminExtrasController = __decorate([
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    (0, common_1.Controller)('admin'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AdminExtrasController);
//# sourceMappingURL=admin-extras.controller.js.map