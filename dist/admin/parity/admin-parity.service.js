"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminParityService = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../../prisma/prisma.service");
let AdminParityService = class AdminParityService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listCancelReasons(userType) {
        const where = userType && userType !== 'all' ? { user_type: userType } : {};
        const data = await this.prisma.order_cancel_reasons.findMany({ where, orderBy: { id: 'desc' } });
        return { total: data.length, data };
    }
    async createCancelReason(dto) {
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
    async updateCancelReason(id, dto) {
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
    async toggleCancelReason(id, status) {
        const updated = await this.prisma.order_cancel_reasons.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Status updated', data: updated };
    }
    async deleteCancelReason(id) {
        await this.prisma.order_cancel_reasons.delete({ where: { id: BigInt(id) } });
        return { message: 'Order cancel reason deleted' };
    }
    async getSystemLanguagesArray() {
        const row = await this.prisma.business_settings.findFirst({ where: { key: 'system_language' } });
        if (!row?.value)
            return [{ id: 1, direction: 'ltr', code: 'en', status: 1, default: true }];
        try {
            const parsed = JSON.parse(row.value);
            return Array.isArray(parsed) && parsed.length ? parsed : [{ id: 1, direction: 'ltr', code: 'en', status: 1, default: true }];
        }
        catch {
            return [{ id: 1, direction: 'ltr', code: 'en', status: 1, default: true }];
        }
    }
    async saveSystemLanguagesArray(langs) {
        const now = new Date();
        const val = JSON.stringify(langs);
        const existing = await this.prisma.business_settings.findFirst({ where: { key: 'system_language' } });
        if (existing) {
            await this.prisma.business_settings.update({ where: { id: existing.id }, data: { value: val, updated_at: now } });
        }
        else {
            await this.prisma.business_settings.create({ data: { key: 'system_language', value: val, created_at: now, updated_at: now } });
        }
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
    async addLanguage(dto) {
        const langs = await this.getSystemLanguagesArray();
        const code = dto.code.trim().toLowerCase();
        if (langs.some((l) => l.code === code))
            throw new common_1.BadRequestException(`Language "${code}" already exists`);
        const nextId = langs.reduce((m, l) => Math.max(m, Number(l.id || 0)), 0) + 1;
        langs.push({ id: nextId, direction: dto.direction || 'ltr', code, status: 1, default: false });
        await this.saveSystemLanguagesArray(langs);
        return { message: 'Language added', data: langs };
    }
    async toggleLanguageStatus(code, status) {
        const langs = await this.getSystemLanguagesArray();
        const target = langs.find((l) => l.code === code);
        if (!target)
            throw new common_1.NotFoundException('Language not found');
        if (target.default && status === 0)
            throw new common_1.BadRequestException('Cannot disable default language');
        target.status = Number(status);
        await this.saveSystemLanguagesArray(langs);
        return { message: 'Language status updated', data: langs };
    }
    async setDefaultLanguage(code) {
        const langs = await this.getSystemLanguagesArray();
        if (!langs.some((l) => l.code === code))
            throw new common_1.NotFoundException('Language not found');
        for (const l of langs) {
            l.default = l.code === code;
            if (l.default)
                l.status = 1;
        }
        await this.saveSystemLanguagesArray(langs);
        return { message: 'Default language updated', data: langs };
    }
    async deleteLanguage(code) {
        const langs = await this.getSystemLanguagesArray();
        const target = langs.find((l) => l.code === code);
        if (!target)
            throw new common_1.NotFoundException('Language not found');
        if (target.default || code === 'en')
            throw new common_1.BadRequestException('Cannot delete default or English language');
        const next = langs.filter((l) => l.code !== code);
        await this.saveSystemLanguagesArray(next);
        return { message: 'Language deleted', data: next };
    }
    async listSmsConfigs() {
        const gateways = ['twilio', 'nexmo', '2factor', 'msg91', 'alphanet_sms'];
        const rows = await this.prisma.addon_settings.findMany({
            where: { settings_type: 'sms_config' },
            orderBy: { key_name: 'asc' },
        });
        const map = new Map(rows.map((r) => [r.key_name || '', r]));
        const data = gateways.map((gw) => {
            const r = map.get(gw);
            let values = {};
            try {
                values = r?.live_values ? JSON.parse(r.live_values) : {};
            }
            catch {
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
    async updateSmsConfig(dto) {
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
        }
        else {
            await this.prisma.addon_settings.create({
                data: {
                    id: (0, crypto_1.randomUUID)(),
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
    async getExternalConfig() {
        const rows = await this.prisma.external_configurations.findMany();
        const data = {};
        for (const r of rows)
            data[r.key] = r.value || '';
        return { data };
    }
    async saveExternalConfig(dto) {
        const now = new Date();
        for (const [key, value] of Object.entries(dto || {})) {
            if (value === undefined)
                continue;
            const existing = await this.prisma.external_configurations.findFirst({ where: { key } });
            if (existing) {
                await this.prisma.external_configurations.update({
                    where: { id: existing.id },
                    data: { value: String(value), updated_at: now },
                });
            }
            else {
                await this.prisma.external_configurations.create({
                    data: { key, value: String(value), created_at: now, updated_at: now },
                });
            }
        }
        return { message: 'External configuration saved' };
    }
    async listParcelOrders(status = 'all', search, zoneId, page = 1, limit = 20) {
        const take = Math.min(limit || 20, 100);
        const skip = (Math.max(page || 1, 1) - 1) * take;
        const where = { order_type: 'parcel' };
        if (status && status !== 'all') {
            if (status === 'scheduled')
                where.scheduled = 1;
            else if (status === 'processing')
                where.order_status = { in: ['confirmed', 'processing'] };
            else if (status === 'item_on_the_way')
                where.order_status = { in: ['handover', 'picked_up'] };
            else if (status === 'offline')
                where.payment_method = 'offline_payment';
            else
                where.order_status = status;
        }
        if (zoneId && zoneId !== 'all' && /^\d+$/.test(zoneId))
            where.zone_id = BigInt(zoneId);
        if (search && /^\d+$/.test(search.trim()))
            where.id = BigInt(search.trim());
        const [total, orders] = await Promise.all([
            this.prisma.orders.count({ where }),
            this.prisma.orders.findMany({ where, take, skip, orderBy: { id: 'desc' } }),
        ]);
        const userIds = [...new Set(orders.map((o) => o.user_id).filter(Boolean))];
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
    async createParcelInstruction(dto) {
        const now = new Date();
        const created = await this.prisma.parcel_delivery_instructions.create({
            data: { instruction: dto.instruction.trim(), status: 1, created_at: now, updated_at: now },
        });
        return { message: 'Parcel instruction added', data: created };
    }
    async toggleParcelInstruction(id, status) {
        const updated = await this.prisma.parcel_delivery_instructions.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Status updated', data: updated };
    }
    async deleteParcelInstruction(id) {
        await this.prisma.parcel_delivery_instructions.delete({ where: { id: BigInt(id) } });
        return { message: 'Parcel instruction deleted' };
    }
    async generateStoreDisbursement() {
        const now = new Date();
        const wallets = await this.prisma.store_wallets.findMany();
        const eligible = wallets.filter((w) => Number(w.total_earning || 0) - Number(w.total_withdrawn || 0) - Number(w.pending_withdraw || 0) > 0);
        if (!eligible.length)
            return { message: 'No eligible stores with withdrawable balance', created: false };
        const stores = await this.prisma.stores.findMany({ select: { id: true, vendor_id: true } });
        const vToStore = new Map(stores.map((s) => [String(s.vendor_id), s.id]));
        const defaultMethod = await this.prisma.withdrawal_methods.findFirst({ orderBy: { id: 'asc' } });
        const methodId = defaultMethod?.id ?? BigInt(1);
        let totalAmount = 0;
        const itemsToCreate = [];
        for (const w of eligible) {
            const sid = vToStore.get(String(w.vendor_id));
            const amt = Math.round((Number(w.total_earning || 0) - Number(w.total_withdrawn || 0) - Number(w.pending_withdraw || 0)) * 100) / 100;
            if (sid && amt > 0) {
                totalAmount += amt;
                itemsToCreate.push({ store_id: sid, amount: amt });
            }
        }
        if (!itemsToCreate.length)
            return { message: 'No eligible stores found', created: false };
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
        const eligible = wallets.filter((w) => Number(w.total_earning || 0) - Number(w.total_withdrawn || 0) - Number(w.pending_withdraw || 0) > 0);
        if (!eligible.length)
            return { message: 'No eligible deliverymen with withdrawable balance', created: false };
        const defaultMethod = await this.prisma.withdrawal_methods.findFirst({ orderBy: { id: 'asc' } });
        const methodId = defaultMethod?.id ?? BigInt(1);
        let totalAmount = 0;
        const itemsToCreate = [];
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
    async updateDisbursementStatus(id, status) {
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
    async decideWithdrawRequest(id, dto) {
        const now = new Date();
        const reqId = BigInt(id);
        const existing = await this.prisma.withdraw_requests.findUnique({ where: { id: reqId } });
        if (!existing)
            throw new common_1.NotFoundException('Withdraw request not found');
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
                }
                else if (dto.approved === 2) {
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
    async listAutomatedMessages() {
        const data = await this.prisma.automated_messages.findMany({ orderBy: { id: 'desc' } });
        return { total: data.length, data };
    }
    async createAutomatedMessage(dto) {
        const now = new Date();
        const created = await this.prisma.automated_messages.create({
            data: { message: dto.message.trim(), status: 1, created_at: now, updated_at: now },
        });
        return { message: 'Automated message created', data: created };
    }
    async toggleAutomatedMessage(id, status) {
        const updated = await this.prisma.automated_messages.update({
            where: { id: BigInt(id) },
            data: { status: Number(status), updated_at: new Date() },
        });
        return { message: 'Status updated', data: updated };
    }
    async deleteAutomatedMessage(id) {
        await this.prisma.automated_messages.delete({ where: { id: BigInt(id) } });
        return { message: 'Deleted' };
    }
    async getCleanableTables() {
        const allowed = [
            'banners', 'campaigns', 'item_campaigns', 'coupons', 'notifications',
            'reviews', 'd_m_reviews', 'wishlists', 'contacts', 'newsletters',
            'expenses', 'account_transactions', 'withdraw_requests', 'advertisements',
            'flash_sales', 'cash_backs', 'wallet_transactions', 'loyalty_point_transactions',
        ];
        const counts = [];
        for (const tbl of allowed) {
            try {
                const res = await this.prisma.$queryRawUnsafe(`SELECT COUNT(*)::bigint AS cnt FROM "${tbl}"`);
                counts.push({ table: tbl, rows: Number(res[0]?.cnt ?? 0) });
            }
            catch {
                counts.push({ table: tbl, rows: 0 });
            }
        }
        return { total: counts.length, data: counts };
    }
    async cleanSelectedTables(tables) {
        const safeWhitelist = new Set([
            'banners', 'campaigns', 'item_campaigns', 'coupons', 'notifications',
            'reviews', 'd_m_reviews', 'wishlists', 'contacts', 'newsletters',
            'expenses', 'account_transactions', 'withdraw_requests', 'advertisements',
            'flash_sales', 'cash_backs', 'wallet_transactions', 'loyalty_point_transactions',
        ]);
        const cleaned = [];
        for (const t of tables || []) {
            if (!safeWhitelist.has(t))
                continue;
            await this.prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
            cleaned.push(t);
        }
        return { message: `Cleaned ${cleaned.length} table(s)`, cleaned };
    }
};
exports.AdminParityService = AdminParityService;
exports.AdminParityService = AdminParityService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AdminParityService);
//# sourceMappingURL=admin-parity.service.js.map