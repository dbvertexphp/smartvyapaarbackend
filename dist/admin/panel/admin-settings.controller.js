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
exports.AdminSettingsController = void 0;
const common_1 = require("@nestjs/common");
const auth_guard_1 = require("../../auth/auth.guard");
const prisma_service_1 = require("../../prisma/prisma.service");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
let AdminSettingsController = class AdminSettingsController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async zonesList(search) {
        const where = {};
        if (search)
            where.name = { contains: search, mode: 'insensitive' };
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
            this.prisma.$queryRawUnsafe(`SELECT id, coordinates::text AS coords FROM zones`),
        ]);
        const cMap = new Map();
        for (const r of coordRows) {
            const pts = [];
            const regex = /\(([-\d.]+),([-\d.]+)\)/g;
            let m;
            while ((m = regex.exec(r.coords || '')) !== null) {
                const lng = parseFloat(m[1]);
                const lat = parseFloat(m[2]);
                if (Number.isFinite(lat) && Number.isFinite(lng))
                    pts.push({ lat, lng });
            }
            cMap.set(String(r.id), pts);
        }
        const sMap = new Map();
        for (const s of stores)
            if (s.zone_id)
                sMap.set(String(s.zone_id), (sMap.get(String(s.zone_id)) || 0) + 1);
        const dMap = new Map();
        for (const d of dms)
            if (d.zone_id)
                dMap.set(String(d.zone_id), (dMap.get(String(d.zone_id)) || 0) + 1);
        const data = zones.map((z) => ({
            ...z,
            polygon: cMap.get(String(z.id)) || [],
            vendors_count: sMap.get(String(z.id)) || 0,
            deliverymen_count: dMap.get(String(z.id)) || 0,
        }));
        return { total: data.length, data };
    }
    async toggleZone(id, b) {
        const allowed = ['status', 'digital_payment', 'cash_on_delivery', 'offline_payment'];
        if (!allowed.includes(b.field))
            throw new common_1.BadRequestException('Invalid field');
        await this.prisma.zones.update({
            where: { id: BigInt(id) },
            data: { [b.field]: Number(b.value), updated_at: new Date() },
        });
        return { message: 'Zone updated' };
    }
    async createZone(b) {
        const name = String(b.name || '').trim();
        if (!name)
            throw new common_1.BadRequestException('Business Zone name is required');
        const coords = Array.isArray(b.coordinates) ? b.coordinates : [];
        if (coords.length < 3) {
            throw new common_1.BadRequestException('Please draw a zone polygon on the map (minimum 3 points required)');
        }
        const displayName = String(b.display_name || name).trim();
        const polyStr = `(${coords.map((c) => `(${Number(c.lng)},${Number(c.lat)})`).join(',')})`;
        const now = new Date();
        await this.prisma.$executeRawUnsafe(`INSERT INTO zones (name, display_name, coordinates, status, cash_on_delivery, digital_payment, offline_payment, created_at, updated_at)
       VALUES ($1, $2, $3::polygon, 1, 1, 1, 1, $4, $4)`, name, displayName, polyStr, now);
        return { message: 'Business zone created successfully!' };
    }
    async deleteZone(id) {
        await this.prisma.zones.delete({ where: { id: BigInt(id) } });
        return { message: 'Zone deleted' };
    }
    async modulesList(search, type) {
        const where = {};
        if (search)
            where.module_name = { contains: search, mode: 'insensitive' };
        if (type && type !== 'all')
            where.module_type = type;
        const [modules, stores] = await Promise.all([
            this.prisma.modules.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.stores.findMany({ select: { module_id: true } }),
        ]);
        const sMap = new Map();
        for (const s of stores)
            sMap.set(String(s.module_id), (sMap.get(String(s.module_id)) || 0) + 1);
        const data = modules.map((m) => ({
            ...m,
            total_vendors: sMap.get(String(m.id)) || 0,
        }));
        return { total: data.length, data };
    }
    async toggleModule(id, status) {
        await this.prisma.modules.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Module status updated' };
    }
    async subPackages(search) {
        const where = {};
        if (search)
            where.package_name = { contains: search, mode: 'insensitive' };
        const [pkgs, txns, subs] = await Promise.all([
            this.prisma.subscription_packages.findMany({ where, orderBy: { id: 'desc' } }),
            this.prisma.subscription_transactions.findMany({ select: { package_id: true, paid_amount: true } }),
            this.prisma.store_subscriptions.findMany({ where: { status: 1 }, select: { package_id: true } }),
        ]);
        const earnMap = new Map();
        for (const t of txns)
            earnMap.set(String(t.package_id), (earnMap.get(String(t.package_id)) || 0) + Number(t.paid_amount || 0));
        const subMap = new Map();
        for (const s of subs)
            subMap.set(String(s.package_id), (subMap.get(String(s.package_id)) || 0) + 1);
        const data = pkgs.map((p) => ({
            ...p,
            total_earning: earnMap.get(String(p.id)) || 0,
            current_subscriber: subMap.get(String(p.id)) || 0,
        }));
        return { total: data.length, data };
    }
    async createSubPackage(b) {
        if (!b.package_name)
            throw new common_1.BadRequestException('Package name required');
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
    async toggleSubPackage(id, status) {
        await this.prisma.subscription_packages.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Status updated' };
    }
    async subSubscribers(zoneId, status = 'all', search) {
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
            if (isExpired)
                expiredCount++;
            else {
                activeCount++;
                if (sub.expiry_date <= soon)
                    expiringSoon++;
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
        if (zoneId && zoneId !== 'all')
            data = data.filter((d) => String(d.zone_id) === String(zoneId));
        if (status === 'active')
            data = data.filter((d) => !d.is_expired);
        if (status === 'expired')
            data = data.filter((d) => d.is_expired);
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
    async socialMediaList() {
        const rows = await this.prisma.social_media.findMany({ orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async createSocialMedia(b) {
        if (!b.name || !b.link)
            throw new common_1.BadRequestException('Name and link are required');
        const created = await this.prisma.social_media.create({
            data: { name: b.name, link: b.link, status: 1, created_at: new Date(), updated_at: new Date() },
        });
        return { message: 'Social media added', data: created };
    }
    async toggleSocialMedia(id, status) {
        await this.prisma.social_media.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Updated' };
    }
    async deleteSocialMedia(id) {
        await this.prisma.social_media.delete({ where: { id: BigInt(id) } });
        return { message: 'Deleted' };
    }
    async getDataSettings(type) {
        const where = type ? { type } : {};
        const rows = await this.prisma.data_settings.findMany({ where });
        return { total: rows.length, data: rows };
    }
    async saveDataSettings(body) {
        const now = new Date();
        const type = body.type || 'admin_landing_page';
        for (const [key, value] of Object.entries(body.items || {})) {
            const existing = await this.prisma.data_settings.findFirst({ where: { key } });
            if (existing) {
                await this.prisma.data_settings.update({ where: { id: existing.id }, data: { value: String(value ?? ''), updated_at: now } });
            }
            else {
                await this.prisma.data_settings.create({ data: { key, value: String(value ?? ''), type, created_at: now, updated_at: now } });
            }
        }
        return { message: 'Settings saved successfully' };
    }
    async offlinePayments(status = 'all', search) {
        const where = {};
        if (status === 'active')
            where.status = 1;
        if (status === 'inactive')
            where.status = 0;
        if (search)
            where.method_name = { contains: search, mode: 'insensitive' };
        const rows = await this.prisma.offline_payment_methods.findMany({ where, orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async notificationSettings(userType = 'admin') {
        const rows = await this.prisma.notification_settings.findMany({
            where: { type: userType },
            orderBy: { id: 'asc' },
        });
        return { total: rows.length, data: rows };
    }
    async updateNotificationSetting(id, b) {
        const allowed = ['push_notification_status', 'mail_status', 'sms_status'];
        if (!allowed.includes(b.field))
            throw new common_1.BadRequestException('Invalid field');
        await this.prisma.notification_settings.update({
            where: { id: BigInt(id) },
            data: { [b.field]: b.value, updated_at: new Date() },
        });
        return { message: 'Notification channel updated' };
    }
    async dbTables() {
        const rows = await this.prisma.$queryRawUnsafe(`SELECT relname, n_live_tup FROM pg_stat_user_tables WHERE schemaname = 'public' ORDER BY relname ASC`);
        const data = rows.map((r) => ({
            name: r.relname.charAt(0).toUpperCase() + r.relname.slice(1),
            table: r.relname,
            count: Number(r.n_live_tup || 0),
        }));
        return { total: data.length, data };
    }
    async getEmailTemplates(type = 'admin') {
        const rows = await this.prisma.email_templates.findMany({
            where: { type },
            orderBy: { id: 'asc' },
        });
        return { total: rows.length, data: rows };
    }
    async updateEmailTemplate(id, b) {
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
        const updated = id !== 'new'
            ? await this.prisma.email_templates.update({ where: { id: BigInt(id) }, data: payload })
            : await this.prisma.email_templates.create({
                data: { ...payload, type: b.type || 'admin', email_type: b.email_type || 'new_advertisement', created_at: new Date() },
            });
        return { message: 'Email template updated', data: updated };
    }
    async fileManager(folder = '') {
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
    async cancelReasons(userType = 'all') {
        const where = userType && userType !== 'all' ? { user_type: userType } : {};
        const rows = await this.prisma.order_cancel_reasons.findMany({ where, orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async createCancelReason(b) {
        if (!b.reason)
            throw new common_1.BadRequestException('Reason required');
        const created = await this.prisma.order_cancel_reasons.create({
            data: { reason: b.reason, user_type: b.user_type || 'customer', status: 1, created_at: new Date(), updated_at: new Date() },
        });
        return { message: 'Cancel reason added', data: created };
    }
    async toggleCancelReason(id, status) {
        await this.prisma.order_cancel_reasons.update({ where: { id: BigInt(id) }, data: { status: Number(status), updated_at: new Date() } });
        return { message: 'Updated' };
    }
    async deleteCancelReason(id) {
        await this.prisma.order_cancel_reasons.delete({ where: { id: BigInt(id) } });
        return { message: 'Deleted' };
    }
    async refundReasons() {
        const rows = await this.prisma.refund_reasons.findMany({ orderBy: { id: 'desc' } });
        return { total: rows.length, data: rows };
    }
    async createRefundReason(b) {
        if (!b.reason)
            throw new common_1.BadRequestException('Reason required');
        const created = await this.prisma.refund_reasons.create({
            data: { reason: b.reason, status: 1, created_at: new Date(), updated_at: new Date() },
        });
        return { message: 'Refund reason added', data: created };
    }
    async toggleRefundReason(id, status) {
        await this.prisma.refund_reasons.update({ where: { id: BigInt(id) }, data: { status: Number(status), updated_at: new Date() } });
        return { message: 'Updated' };
    }
    async deleteRefundReason(id) {
        await this.prisma.refund_reasons.delete({ where: { id: BigInt(id) } });
        return { message: 'Deleted' };
    }
    async automatedMessages(search) {
        const where = search ? { message: { contains: search, mode: 'insensitive' } } : {};
        const rows = await this.prisma.automated_messages.findMany({ where, orderBy: { id: 'asc' } });
        return { total: rows.length, data: rows };
    }
    async createAutomatedMessage(b) {
        if (!b.message)
            throw new common_1.BadRequestException('Message required');
        const created = await this.prisma.automated_messages.create({
            data: { message: b.message, status: 1, created_at: new Date(), updated_at: new Date() },
        });
        return { message: 'Automated message added', data: created };
    }
    async toggleAutomatedMessage(id, status) {
        await this.prisma.automated_messages.update({ where: { id: BigInt(id) }, data: { status: Number(status), updated_at: new Date() } });
        return { message: 'Updated' };
    }
    async deleteAutomatedMessage(id) {
        await this.prisma.automated_messages.delete({ where: { id: BigInt(id) } });
        return { message: 'Deleted' };
    }
};
exports.AdminSettingsController = AdminSettingsController;
__decorate([
    (0, common_1.Get)('zones'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "zonesList", null);
__decorate([
    (0, common_1.Put)('zones/:id/toggle'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "toggleZone", null);
__decorate([
    (0, common_1.Post)('zones'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "createZone", null);
__decorate([
    (0, common_1.Delete)('zones/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "deleteZone", null);
__decorate([
    (0, common_1.Get)('modules'),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "modulesList", null);
__decorate([
    (0, common_1.Put)('modules/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "toggleModule", null);
__decorate([
    (0, common_1.Get)('subscription/packages'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "subPackages", null);
__decorate([
    (0, common_1.Post)('subscription/packages'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "createSubPackage", null);
__decorate([
    (0, common_1.Put)('subscription/packages/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "toggleSubPackage", null);
__decorate([
    (0, common_1.Get)('subscription/subscribers'),
    __param(0, (0, common_1.Query)('zone_id')),
    __param(1, (0, common_1.Query)('status')),
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "subSubscribers", null);
__decorate([
    (0, common_1.Get)('social-media'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "socialMediaList", null);
__decorate([
    (0, common_1.Post)('social-media'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "createSocialMedia", null);
__decorate([
    (0, common_1.Put)('social-media/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "toggleSocialMedia", null);
__decorate([
    (0, common_1.Delete)('social-media/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "deleteSocialMedia", null);
__decorate([
    (0, common_1.Get)('data-settings'),
    __param(0, (0, common_1.Query)('type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "getDataSettings", null);
__decorate([
    (0, common_1.Post)('data-settings/bulk'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "saveDataSettings", null);
__decorate([
    (0, common_1.Get)('offline-payment-methods'),
    __param(0, (0, common_1.Query)('status')),
    __param(1, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "offlinePayments", null);
__decorate([
    (0, common_1.Get)('notification-settings'),
    __param(0, (0, common_1.Query)('user_type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "notificationSettings", null);
__decorate([
    (0, common_1.Put)('notification-settings/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "updateNotificationSetting", null);
__decorate([
    (0, common_1.Get)('db-tables'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "dbTables", null);
__decorate([
    (0, common_1.Get)('email-templates'),
    __param(0, (0, common_1.Query)('type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "getEmailTemplates", null);
__decorate([
    (0, common_1.Put)('email-templates/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "updateEmailTemplate", null);
__decorate([
    (0, common_1.Get)('file-manager'),
    __param(0, (0, common_1.Query)('folder')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "fileManager", null);
__decorate([
    (0, common_1.Get)('cancel-reasons'),
    __param(0, (0, common_1.Query)('user_type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "cancelReasons", null);
__decorate([
    (0, common_1.Post)('cancel-reasons'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "createCancelReason", null);
__decorate([
    (0, common_1.Put)('cancel-reasons/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "toggleCancelReason", null);
__decorate([
    (0, common_1.Delete)('cancel-reasons/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "deleteCancelReason", null);
__decorate([
    (0, common_1.Get)('refund-reasons'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "refundReasons", null);
__decorate([
    (0, common_1.Post)('refund-reasons'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "createRefundReason", null);
__decorate([
    (0, common_1.Put)('refund-reasons/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "toggleRefundReason", null);
__decorate([
    (0, common_1.Delete)('refund-reasons/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "deleteRefundReason", null);
__decorate([
    (0, common_1.Get)('automated-messages'),
    __param(0, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "automatedMessages", null);
__decorate([
    (0, common_1.Post)('automated-messages'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "createAutomatedMessage", null);
__decorate([
    (0, common_1.Put)('automated-messages/:id/status'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "toggleAutomatedMessage", null);
__decorate([
    (0, common_1.Delete)('automated-messages/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminSettingsController.prototype, "deleteAutomatedMessage", null);
exports.AdminSettingsController = AdminSettingsController = __decorate([
    (0, common_1.Controller)('admin/business-settings'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AdminSettingsController);
//# sourceMappingURL=admin-settings.controller.js.map