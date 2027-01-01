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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrderV1Controller = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const promises_1 = require("fs/promises");
const path_1 = require("path");
const prisma_service_1 = require("../../../prisma/prisma.service");
const user_access_token_service_1 = require("../../../user/auth/V1/token/user-access-token.service");
const user_auth_guard_1 = require("../../../user/auth/V1/user-auth.guard");
const api_v1_helpers_1 = require("../common/api-v1.helpers");
const PAST_STATUSES = [
    'delivered',
    'canceled',
    'refund_requested',
    'refund_request_canceled',
    'refunded',
    'failed',
];
let OrderV1Controller = class OrderV1Controller {
    prisma;
    tokenService;
    constructor(prisma, tokenService) {
        this.prisma = prisma;
        this.tokenService = tokenService;
    }
    async enrichOrders(orders) {
        if (!orders.length)
            return [];
        const orderIds = orders.map((o) => o.id);
        const storeIds = [
            ...new Set(orders.map((o) => o.store_id).filter((x) => x !== null)),
        ];
        const dmIds = [
            ...new Set(orders
                .map((o) => o.delivery_man_id)
                .filter((x) => x !== null)),
        ];
        const parcelIds = [
            ...new Set(orders
                .map((o) => o.parcel_category_id)
                .filter((x) => x !== null)),
        ];
        const [stores, dms, parcels, refunds, detailCounts] = await Promise.all([
            storeIds.length
                ? this.prisma.stores.findMany({ where: { id: { in: storeIds } } })
                : Promise.resolve([]),
            dmIds.length
                ? this.prisma.delivery_men.findMany({ where: { id: { in: dmIds } } })
                : Promise.resolve([]),
            parcelIds.length
                ? this.prisma.parcel_categories.findMany({
                    where: { id: { in: parcelIds } },
                })
                : Promise.resolve([]),
            this.prisma.refunds.findMany({ where: { order_id: { in: orderIds } } }),
            this.prisma.order_details.groupBy({
                by: ['order_id'],
                where: { order_id: { in: orderIds } },
                _count: { id: true },
            }),
        ]);
        const storeMap = new Map(stores.map((s) => [String(s.id), (0, api_v1_helpers_1.formatStoreForApi)(s)]));
        const dmMap = new Map(dms.map((d) => [
            String(d.id),
            { ...d, image_full_url: (0, api_v1_helpers_1.fullUrl)('delivery-man', d.image) },
        ]));
        const parcelMap = new Map(parcels.map((p) => [String(p.id), p]));
        const refundMap = new Map(refunds.map((r) => [String(r.order_id), r]));
        const countMap = new Map(detailCounts.map((c) => [String(c.order_id), c._count.id]));
        return orders.map((o) => {
            const ref = refundMap.get(String(o.id));
            return {
                ...o,
                order_amount: Number(o.order_amount || 0),
                delivery_charge: Number(o.delivery_charge || 0),
                total_tax_amount: Number(o.total_tax_amount || 0),
                coupon_discount_amount: Number(o.coupon_discount_amount || 0),
                dm_tips: Number(o.dm_tips || 0),
                delivery_address: (0, api_v1_helpers_1.parseJson)(o.delivery_address, null),
                store: o.store_id ? storeMap.get(String(o.store_id)) || null : null,
                delivery_man: o.delivery_man_id
                    ? dmMap.get(String(o.delivery_man_id)) || null
                    : null,
                parcel_category: o.parcel_category_id
                    ? parcelMap.get(String(o.parcel_category_id)) || null
                    : null,
                details_count: countMap.get(String(o.id)) ?? 0,
                refund_cancellation_note: ref?.admin_note ?? null,
                refund_customer_note: ref?.customer_note ?? null,
            };
        });
    }
    async cancellationReasons(type, userType, limit = '25', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 25));
        const page = Math.max(1, Number(offset) || 1);
        const t = type || userType;
        const where = { status: 1, ...(t ? { user_type: t } : {}) };
        const [total_size, data] = await Promise.all([
            this.prisma.order_cancel_reasons.count({ where }),
            this.prisma.order_cancel_reasons.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { id: 'desc' },
            }),
        ]);
        return { total_size, limit: String(limit), offset: String(offset), data };
    }
    async automatedMessages(limit = '25', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 25));
        const page = Math.max(1, Number(offset) || 1);
        const where = { status: 1 };
        const [total_size, data] = await Promise.all([
            this.prisma.automated_messages.count({ where }),
            this.prisma.automated_messages.findMany({
                where,
                select: { id: true, message: true },
                orderBy: { id: 'desc' },
                skip: (page - 1) * take,
                take,
            }),
        ]);
        return { total_size, limit: String(limit), offset: String(offset), data };
    }
    async parcelInstructions(limit = '25', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 25));
        const page = Math.max(1, Number(offset) || 1);
        const where = { status: 1 };
        const [total_size, data] = await Promise.all([
            this.prisma.parcel_delivery_instructions.count({ where }),
            this.prisma.parcel_delivery_instructions.findMany({
                where,
                skip: (page - 1) * take,
                take,
                orderBy: { id: 'desc' },
            }),
        ]);
        return { total_size, limit: String(limit), offset: String(offset), data };
    }
    async mostTips() {
        const rows = await this.prisma.orders.findMany({
            where: { dm_tips: { gt: 0 } },
            select: { dm_tips: true },
            take: 1000,
        });
        const freq = new Map();
        let best = null;
        let bestCount = 0;
        for (const r of rows) {
            const val = Number(r.dm_tips || 0);
            const c = (freq.get(val) || 0) + 1;
            freq.set(val, c);
            if (c > bestCount) {
                bestCount = c;
                best = val;
            }
        }
        return { most_tips_amount: best };
    }
    async orderAgain(req, zoneHeader, moduleHeader, latHeader, lngHeader, res) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required'));
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const userId = BigInt(req.user.sub);
        const prevOrders = await this.prisma.orders.findMany({
            where: { user_id: userId, is_guest: 0, store_id: { not: null } },
            orderBy: { id: 'desc' },
            select: { store_id: true },
            take: 100,
        });
        const storeIds = [
            ...new Set(prevOrders.map((o) => o.store_id).filter(Boolean)),
        ];
        if (!storeIds.length)
            return res.status(200).json([]);
        const stores = await this.prisma.stores.findMany({
            where: {
                id: { in: storeIds },
                status: 1,
                zone_id: { in: zoneIds },
                ...(moduleId ? { module_id: moduleId } : {}),
            },
            take: 20,
        });
        const lat = latHeader ? Number(latHeader) : undefined;
        const lng = lngHeader ? Number(lngHeader) : undefined;
        const result = await Promise.all(stores.map(async (st) => {
            const items = await this.prisma.items.findMany({
                where: { store_id: st.id, status: 1 },
                take: 5,
                orderBy: { order_count: 'desc' },
            });
            return {
                ...(0, api_v1_helpers_1.formatStoreForApi)(st, lat, lng),
                items: items.map((it) => (0, api_v1_helpers_1.formatItemForApi)(it, st)),
            };
        }));
        return res.status(200).json(result);
    }
    async listOrders(req, guestId, limit = '20', offset = '1', res) {
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!authUser && !guestId)
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('guest_id', 'The guest id field is required.'));
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = {
            user_id: authUser ?? BigInt(guestId),
            order_status: { in: PAST_STATUSES },
            order_type: { not: 'pos' },
            ...(authUser ? { is_guest: 0 } : {}),
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.orders.count({ where }),
            this.prisma.orders.findMany({
                where,
                orderBy: { id: 'desc' },
                skip: (page - 1) * take,
                take,
            }),
        ]);
        return res.status(200).json({
            total_size,
            limit: String(limit),
            offset: String(offset),
            orders: await this.enrichOrders(rows),
        });
    }
    async runningOrders(req, guestId, limit = '20', offset = '1', res) {
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!authUser && !guestId)
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('guest_id', 'The guest id field is required.'));
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const page = Math.max(1, Number(offset) || 1);
        const where = {
            user_id: authUser ?? BigInt(guestId),
            order_status: { notIn: PAST_STATUSES },
            order_type: { not: 'pos' },
            ...(authUser ? { is_guest: 0 } : {}),
        };
        const [total_size, rows] = await Promise.all([
            this.prisma.orders.count({ where }),
            this.prisma.orders.findMany({
                where,
                orderBy: { id: 'desc' },
                skip: (page - 1) * take,
                take,
            }),
        ]);
        return res.status(200).json({
            total_size,
            limit: String(limit),
            offset: String(offset),
            orders: await this.enrichOrders(rows),
        });
    }
    async orderDetails(req, orderId, res) {
        if (!orderId)
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('order_id', 'The order id field is required.'));
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        const order = await this.prisma.orders.findFirst({
            where: {
                id: BigInt(orderId),
                ...(authUser ? { user_id: authUser, is_guest: 0 } : {}),
            },
        });
        if (!order)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('order', 'Not found'));
        const details = await this.prisma.order_details.findMany({
            where: { order_id: order.id },
        });
        if (details.length > 0) {
            let grandDiscount = 0;
            let grandSelling = 0;
            const formatted = details.map((d, idx) => {
                const price = Number(d.price || 0);
                const discount = Number(d.discount_on_item || 0);
                const qty = Number(d.quantity || 1);
                const unitSell = Math.round(Math.max(0, price - discount) * 100) / 100;
                const totalSell = Math.round(unitSell * qty * 100) / 100;
                const totalDisc = Math.round(discount * qty * 100) / 100;
                grandDiscount += totalDisc;
                grandSelling += totalSell;
                return {
                    ...d,
                    price,
                    discount_on_item: discount,
                    tax_amount: Number(d.tax_amount || 0),
                    item_details: (0, api_v1_helpers_1.parseJson)(d.item_details, {}),
                    variation: (0, api_v1_helpers_1.parseJson)(d.variation, []),
                    add_ons: (0, api_v1_helpers_1.parseJson)(d.add_ons, []),
                    selling_price: totalSell,
                    total_discount_on_price: totalDisc,
                    ...(idx === 0 ? { is_guest: Number(order.is_guest || 0) } : {}),
                };
            });
            const last = formatted[formatted.length - 1];
            last.grand_total_discount = Math.floor(grandDiscount);
            last.grand_total_selling_price = Math.round(grandSelling);
            return res.status(200).json(formatted);
        }
        if (order.order_type === 'parcel' || order.prescription_order === 1) {
            return res.status(200).json({
                ...order,
                delivery_address: (0, api_v1_helpers_1.parseJson)(order.delivery_address, null),
                order_attachment: (0, api_v1_helpers_1.parseJson)(order.order_attachment, []),
            });
        }
        return res.status(404).json((0, api_v1_helpers_1.apiError)('order', 'Not found'));
    }
    async getInvoiceDownloadUrl(id, res) {
        const order = await this.prisma.orders.findUnique({
            where: { id: BigInt(id) },
        });
        if (!order)
            return res
                .status(404)
                .json({ status: false, message: 'Order data not found' });
        const downloadUrl = `${api_v1_helpers_1.APP_BASE_URL}/api/admin/order/details/${order.id}`;
        return res.status(200).json({
            status: true,
            message: 'Invoice generated successfully',
            download_url: downloadUrl,
            file_name: `invoice_${order.id}.pdf`,
        });
    }
    async placeOrder(req, body, moduleHeader, zoneHeader, res) {
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        const uid = authUser ?? (body?.guest_id ? BigInt(body.guest_id) : null);
        if (!uid)
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('guest_id', 'User authentication or guest_id is required.'));
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader) ?? BigInt(body.module_id || 2);
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        const now = new Date();
        const deliveryAddr = typeof body.delivery_address === 'string'
            ? body.delivery_address
            : JSON.stringify({
                contact_person_name: body.contact_person_name || '',
                contact_person_number: body.contact_person_number || '',
                contact_person_email: body.contact_person_email || '',
                address_type: body.address_type || 'Delivery',
                address: body.address || '',
                floor: body.floor || '',
                road: body.road || '',
                house: body.house || '',
                longitude: body.longitude || '',
                latitude: body.latitude || '',
            });
        const isCod = body.payment_method === 'cash_on_delivery';
        const order = await this.prisma.orders.create({
            data: {
                user_id: uid,
                store_id: body.store_id ? BigInt(body.store_id) : null,
                module_id: moduleId,
                zone_id: body.zone_id ? BigInt(body.zone_id) : (zoneIds[0] ?? null),
                order_amount: Number(body.order_amount || 0),
                coupon_discount_amount: Number(body.coupon_discount_amount || 0),
                coupon_code: body.coupon_code || null,
                payment_status: isCod || body.payment_method === 'offline_payment'
                    ? 'unpaid'
                    : 'paid',
                order_status: body.payment_method === 'digital_payment' ? 'failed' : 'pending',
                total_tax_amount: Number(body.total_tax_amount || 0),
                payment_method: body.payment_method || 'cash_on_delivery',
                order_type: body.order_type || 'delivery',
                order_note: body.order_note || null,
                delivery_charge: Number(body.delivery_charge || 0),
                original_delivery_charge: Number(body.delivery_charge || 0),
                dm_tips: Number(body.dm_tips || 0),
                delivery_address: deliveryAddr,
                schedule_at: body.schedule_at ? new Date(body.schedule_at) : now,
                scheduled: body.schedule_at ? 1 : 0,
                is_guest: authUser ? 0 : 1,
                cutlery: body.cutlery ? 1 : 0,
                unavailable_item_note: body.unavailable_item_note || null,
                delivery_instruction: body.delivery_instruction || null,
                parcel_category_id: body.parcel_category_id
                    ? BigInt(body.parcel_category_id)
                    : null,
                receiver_details: body.receiver_details
                    ? JSON.stringify(body.receiver_details)
                    : null,
                charge_payer: body.charge_payer || null,
                distance: Number(body.distance || 0),
                otp: String(Math.floor(1000 + Math.random() * 9000)),
                pending: now,
                created_at: now,
                updated_at: now,
            },
        });
        let cartItems = Array.isArray(body.cart) ? body.cart : [];
        if (!cartItems.length && body.order_type !== 'parcel') {
            cartItems = await this.prisma.carts.findMany({
                where: {
                    user_id: uid,
                    is_guest: authUser ? 0 : 1,
                    module_id: moduleId,
                },
            });
        }
        if (cartItems.length) {
            for (const c of cartItems) {
                const item = c.item_id
                    ? await this.prisma.items.findUnique({
                        where: { id: BigInt(c.item_id) },
                    })
                    : null;
                await this.prisma.order_details.create({
                    data: {
                        order_id: order.id,
                        item_id: c.item_id ? BigInt(c.item_id) : null,
                        item_campaign_id: c.item_campaign_id
                            ? BigInt(c.item_campaign_id)
                            : null,
                        item_details: item ? JSON.stringify((0, api_v1_helpers_1.formatItemForApi)(item)) : null,
                        price: Number(c.price ?? item?.price ?? 0),
                        quantity: Number(c.quantity || 1),
                        discount_on_item: Number(c.discount_on_item || 0),
                        discount_type: c.discount_type || 'discount_on_product',
                        tax_amount: Number(c.tax_amount || 0),
                        variant: c.variant || '',
                        variation: typeof c.variation === 'string'
                            ? c.variation
                            : JSON.stringify(c.variation || []),
                        add_ons: typeof c.add_ons === 'string'
                            ? c.add_ons
                            : JSON.stringify(c.add_ons || []),
                        created_at: now,
                        updated_at: now,
                    },
                });
                if (item) {
                    await this.prisma.items.update({
                        where: { id: item.id },
                        data: {
                            order_count: (item.order_count || 0) + 1,
                            stock: item.stock !== null
                                ? Math.max(0, Number(item.stock) - Number(c.quantity || 1))
                                : item.stock,
                        },
                    });
                }
            }
            await this.prisma.carts.deleteMany({
                where: {
                    user_id: uid,
                    is_guest: authUser ? 0 : 1,
                    module_id: moduleId,
                },
            });
        }
        await this.prisma.order_references.create({
            data: {
                order_id: order.id,
                is_reviewed: 0,
                is_review_canceled: 0,
                created_at: now,
                updated_at: now,
            },
        });
        return res.status(200).json({
            message: 'Order placed successfully',
            order_id: Number(order.id),
            total_ammount: Number(order.order_amount || 0),
            status: order.order_status,
            created_at: order.created_at,
            user_id: Number(uid),
        });
    }
    async prescriptionPlaceOrder(req, body, moduleHeader, zoneHeader, files, res) {
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        const uid = authUser ?? (body?.guest_id ? BigInt(body.guest_id) : null);
        if (!uid)
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('guest_id', 'User authentication or guest_id is required.'));
        if (!body?.store_id)
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('store_id', 'store_id is required.'));
        const savedAttachments = [];
        if (files?.length) {
            const dir = (0, path_1.join)(process.cwd(), 'uploads', 'order');
            await (0, promises_1.mkdir)(dir, { recursive: true });
            for (const f of files) {
                const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${(0, path_1.extname)(f.originalname) || '.png'}`;
                await (0, promises_1.writeFile)((0, path_1.join)(dir, name), f.buffer);
                savedAttachments.push({ img: name, storage: 'public' });
            }
        }
        const now = new Date();
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        const order = await this.prisma.orders.create({
            data: {
                user_id: uid,
                store_id: BigInt(body.store_id),
                module_id: (0, api_v1_helpers_1.parseModuleId)(moduleHeader) ?? BigInt(body.module_id || 2),
                zone_id: body.zone_id ? BigInt(body.zone_id) : (zoneIds[0] ?? null),
                order_amount: Number(body.order_amount || 0),
                delivery_charge: Number(body.delivery_charge || 0),
                payment_method: 'cash_on_delivery',
                payment_status: 'unpaid',
                order_status: 'pending',
                order_type: 'delivery',
                prescription_order: 1,
                order_attachment: JSON.stringify(savedAttachments),
                order_note: body.order_note || null,
                delivery_address: typeof body.delivery_address === 'string'
                    ? body.delivery_address
                    : JSON.stringify(body.delivery_address || {}),
                is_guest: authUser ? 0 : 1,
                otp: String(Math.floor(1000 + Math.random() * 9000)),
                pending: now,
                created_at: now,
                updated_at: now,
            },
        });
        return res.status(200).json({
            message: 'Prescription order placed successfully',
            order_id: Number(order.id),
        });
    }
    async cancelOrder(req, body, res) {
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!body?.reason || !body?.order_id || (!authUser && !body?.guest_id)) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'order_id and reason are required.'));
        }
        const uid = authUser ?? BigInt(body.guest_id);
        const order = await this.prisma.orders.findFirst({
            where: {
                id: BigInt(body.order_id),
                user_id: uid,
                order_type: { not: 'pos' },
                ...(authUser ? { is_guest: 0 } : {}),
            },
        });
        if (!order)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('order', 'Not found'));
        if (!['pending', 'failed', 'canceled'].includes(order.order_status || '')) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('order', 'You can not cancel after confirm'));
        }
        const details = await this.prisma.order_details.findMany({
            where: { order_id: order.id },
        });
        for (const d of details) {
            if (d.item_id) {
                await this.prisma.items.updateMany({
                    where: { id: d.item_id },
                    data: { stock: { increment: Number(d.quantity || 1) } },
                });
            }
        }
        const now = new Date();
        await this.prisma.orders.update({
            where: { id: order.id },
            data: {
                order_status: 'canceled',
                canceled: now,
                cancellation_reason: String(body.reason).slice(0, 255),
                canceled_by: 'customer',
                updated_at: now,
            },
        });
        return res.status(200).json({ message: 'Order canceled successfully' });
    }
    async refundRequest(req, body, files, res) {
        const activeSetting = await this.prisma.business_settings.findFirst({
            where: { key: 'refund_active_status' },
        });
        if (activeSetting && activeSetting.value === '0') {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('order', 'You can not request for a refund'));
        }
        if (!body?.customer_reason || !body?.order_id) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'order_id and customer_reason are required.'));
        }
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        const order = await this.prisma.orders.findFirst({
            where: {
                id: BigInt(body.order_id),
                ...(authUser ? { user_id: authUser, is_guest: 0 } : {}),
                order_type: { not: 'pos' },
            },
        });
        if (!order)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('order', 'Not found'));
        if (order.order_status !== 'delivered' || order.payment_status !== 'paid') {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('order', 'Something went wrong'));
        }
        const savedImgs = [];
        if (files?.length) {
            const dir = (0, path_1.join)(process.cwd(), 'uploads', 'refund');
            await (0, promises_1.mkdir)(dir, { recursive: true });
            for (const f of files) {
                const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${(0, path_1.extname)(f.originalname) || '.png'}`;
                await (0, promises_1.writeFile)((0, path_1.join)(dir, name), f.buffer);
                savedImgs.push({ img: name, storage: 'public' });
            }
        }
        const refundAmount = Math.max(0, Number(order.order_amount || 0) -
            Number(order.delivery_charge || 0) -
            Number(order.dm_tips || 0));
        const now = new Date();
        await this.prisma.$transaction([
            this.prisma.refunds.create({
                data: {
                    order_id: order.id,
                    user_id: order.user_id ?? 0n,
                    order_status: order.order_status,
                    refund_status: 'pending',
                    refund_method: body.refund_method || 'wallet',
                    customer_reason: String(body.customer_reason).slice(0, 254),
                    customer_note: body.customer_note || null,
                    refund_amount: refundAmount,
                    image: JSON.stringify(savedImgs),
                    created_at: now,
                    updated_at: now,
                },
            }),
            this.prisma.orders.update({
                where: { id: order.id },
                data: {
                    order_status: 'refund_requested',
                    refund_requested: now,
                    updated_at: now,
                },
            }),
        ]);
        return res
            .status(200)
            .json({ message: 'Refund request placed successfully' });
    }
    async refundReasons() {
        const refund_reasons = await this.prisma.refund_reasons.findMany({
            where: { status: 1 },
        });
        return { refund_reasons };
    }
    async trackOrder(req, orderId, contactNumber, res) {
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!orderId || (!authUser && !contactNumber)) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'order_id (and contact_number for guests) is required.'));
        }
        const order = await this.prisma.orders.findFirst({
            where: {
                id: BigInt(orderId),
                order_type: { not: 'pos' },
                ...(authUser ? { user_id: authUser } : {}),
            },
        });
        if (!order)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('order', 'Not found'));
        if (!authUser && contactNumber) {
            const addr = (0, api_v1_helpers_1.parseJson)(order.delivery_address, {});
            const normIn = contactNumber.replace(/\D/g, '').slice(-10);
            const normAddr = String(addr?.contact_person_number || '')
                .replace(/\D/g, '')
                .slice(-10);
            if (normIn && normAddr && normIn !== normAddr) {
                return res.status(404).json((0, api_v1_helpers_1.apiError)('order', 'Not found'));
            }
        }
        const [enriched] = await this.enrichOrders([order]);
        const offline = await this.prisma.offline_payments.findFirst({
            where: { order_id: order.id },
        });
        const dtParts = String(enriched.store?.delivery_time || '30-40').split('-');
        return res.status(200).json({
            ...enriched,
            min_delivery_time: Number(dtParts[0]) || 0,
            max_delivery_time: Number(dtParts[1]) || 0,
            offline_payment: offline
                ? {
                    input: (0, api_v1_helpers_1.parseJson)(offline.payment_info, {}),
                    data: {
                        status: offline.status,
                        customer_note: offline.customer_note,
                    },
                    method_fields: (0, api_v1_helpers_1.parseJson)(offline.method_fields, []),
                }
                : null,
        });
    }
    async updatePaymentMethod(req, body, res) {
        const authUser = await (0, api_v1_helpers_1.extractOptionalUserId)(req, this.tokenService);
        if (!body?.order_id || (!authUser && !body?.guest_id)) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'order_id is required.'));
        }
        const uid = authUser ?? BigInt(body.guest_id);
        const order = await this.prisma.orders.findFirst({
            where: {
                id: BigInt(body.order_id),
                user_id: uid,
                order_type: { not: 'pos' },
            },
        });
        if (!order)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('order', 'Not found'));
        const now = new Date();
        if (order.payment_method !== 'partial_payment') {
            await this.prisma.orders.update({
                where: { id: order.id },
                data: {
                    payment_method: 'cash_on_delivery',
                    order_status: 'pending',
                    pending: now,
                    updated_at: now,
                },
            });
        }
        else {
            await this.prisma.orders.update({
                where: { id: order.id },
                data: { order_status: 'pending', pending: now, updated_at: now },
            });
            await this.prisma.order_payments.updateMany({
                where: { order_id: order.id, payment_status: 'unpaid' },
                data: { payment_method: 'cash_on_delivery', updated_at: now },
            });
        }
        return res
            .status(200)
            .json({ message: 'Payment method updated successfully' });
    }
    async offlinePayment(body, res) {
        if (!body?.order_id || !body?.method_id) {
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('validation', 'order_id and method_id are required.'));
        }
        const order = await this.prisma.orders.findUnique({
            where: { id: BigInt(body.order_id) },
        });
        if (!order)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('order', 'Order not found'));
        const method = await this.prisma.offline_payment_methods.findFirst({
            where: { id: BigInt(body.method_id), status: 1 },
        });
        const info = {
            method_id: body.method_id,
            method_name: method?.method_name || '',
        };
        const fields = (0, api_v1_helpers_1.parseJson)(method?.method_informations, []);
        for (const f of fields) {
            if (f?.customer_input && body[f.customer_input] !== undefined) {
                info[f.customer_input] = body[f.customer_input];
            }
        }
        const now = new Date();
        const existing = await this.prisma.offline_payments.findFirst({
            where: { order_id: order.id },
        });
        if (existing) {
            await this.prisma.offline_payments.update({
                where: { id: existing.id },
                data: {
                    payment_info: JSON.stringify(info),
                    customer_note: body.customer_note ?? existing.customer_note,
                    method_fields: method?.method_fields || null,
                    updated_at: now,
                },
            });
        }
        else {
            await this.prisma.offline_payments.create({
                data: {
                    order_id: order.id,
                    payment_info: JSON.stringify(info),
                    customer_note: body.customer_note || null,
                    method_fields: method?.method_fields || null,
                    status: 'pending',
                    created_at: now,
                    updated_at: now,
                },
            });
        }
        return res.status(200).json({ payment: 'success' });
    }
    async updateOfflinePaymentInfo(body, res) {
        if (!body?.order_id)
            return res
                .status(403)
                .json((0, api_v1_helpers_1.apiError)('order_id', 'The order id field is required.'));
        const existing = await this.prisma.offline_payments.findFirst({
            where: { order_id: BigInt(body.order_id) },
        });
        if (!existing)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('offline_payment', 'Not found'));
        const oldInfo = (0, api_v1_helpers_1.parseJson)(existing.payment_info, {});
        const methodId = oldInfo.method_id;
        const method = methodId
            ? await this.prisma.offline_payment_methods.findUnique({
                where: { id: BigInt(methodId) },
            })
            : null;
        const info = {
            method_id: methodId,
            method_name: method?.method_name || oldInfo.method_name || '',
        };
        const fields = (0, api_v1_helpers_1.parseJson)(method?.method_informations, []);
        for (const f of fields) {
            if (f?.customer_input && body[f.customer_input] !== undefined) {
                info[f.customer_input] = body[f.customer_input];
            }
        }
        await this.prisma.offline_payments.update({
            where: { id: existing.id },
            data: {
                customer_note: body.customer_note ?? existing.customer_note,
                payment_info: JSON.stringify(info),
                status: 'pending',
                updated_at: new Date(),
            },
        });
        return res
            .status(200)
            .json({ payment: 'Payment_Info_Updated_successfully' });
    }
};
exports.OrderV1Controller = OrderV1Controller;
__decorate([
    (0, common_1.Get)('customer/order/cancellation-reasons'),
    __param(0, (0, common_1.Query)('type')),
    __param(1, (0, common_1.Query)('user_type')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "cancellationReasons", null);
__decorate([
    (0, common_1.Get)('customer/automated-message'),
    __param(0, (0, common_1.Query)('limit')),
    __param(1, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "automatedMessages", null);
__decorate([
    (0, common_1.Get)('customer/order/parcel-instructions'),
    __param(0, (0, common_1.Query)('limit')),
    __param(1, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "parcelInstructions", null);
__decorate([
    (0, common_1.Get)('most-tips'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "mostTips", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/visit-again'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Headers)('latitude')),
    __param(4, (0, common_1.Headers)('longitude')),
    __param(5, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "orderAgain", null);
__decorate([
    (0, common_1.Get)('customer/order/list'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('guest_id')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "listOrders", null);
__decorate([
    (0, common_1.Get)('customer/order/running-orders'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('guest_id')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "runningOrders", null);
__decorate([
    (0, common_1.Get)('customer/order/details'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('order_id')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "orderDetails", null);
__decorate([
    (0, common_1.Get)('customer/order/get-invoice-download-url/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "getInvoiceDownloadUrl", null);
__decorate([
    (0, common_1.Post)('customer/order/place'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Headers)('zoneid')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "placeOrder", null);
__decorate([
    (0, common_1.Post)('customer/order/prescription/place'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FilesInterceptor)('order_attachment')),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Headers)('zoneid')),
    __param(4, (0, common_1.UploadedFiles)()),
    __param(5, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String, String, Array, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "prescriptionPlaceOrder", null);
__decorate([
    (0, common_1.Put)('customer/order/cancel'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "cancelOrder", null);
__decorate([
    (0, common_1.Post)('customer/order/refund-request'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FilesInterceptor)('image')),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.UploadedFiles)()),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Array, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "refundRequest", null);
__decorate([
    (0, common_1.Get)('customer/order/refund-reasons'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "refundReasons", null);
__decorate([
    (0, common_1.Get)('customer/order/track'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('order_id')),
    __param(2, (0, common_1.Query)('contact_number')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "trackOrder", null);
__decorate([
    (0, common_1.Put)('customer/order/payment-method'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "updatePaymentMethod", null);
__decorate([
    (0, common_1.Put)('customer/order/offline-payment'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "offlinePayment", null);
__decorate([
    (0, common_1.Put)('customer/order/offline-payment-update'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OrderV1Controller.prototype, "updateOfflinePaymentInfo", null);
exports.OrderV1Controller = OrderV1Controller = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        user_access_token_service_1.UserAccessTokenService])
], OrderV1Controller);
//# sourceMappingURL=order-v1.controller.js.map