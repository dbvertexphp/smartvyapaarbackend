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
exports.CustomerExtraV1Controller = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const crypto_1 = require("crypto");
const promises_1 = require("fs/promises");
const path_1 = require("path");
const prisma_service_1 = require("../../../prisma/prisma.service");
const user_auth_guard_1 = require("../../../user/auth/V1/user-auth.guard");
const api_v1_helpers_1 = require("../common/api-v1.helpers");
let CustomerExtraV1Controller = class CustomerExtraV1Controller {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async ensureUserInfo(userId) {
        let info = await this.prisma.user_infos.findFirst({ where: { user_id: userId } });
        if (!info) {
            const user = await this.prisma.users.findUnique({ where: { id: userId } });
            if (!user)
                return null;
            const now = new Date();
            info = await this.prisma.user_infos.create({
                data: {
                    user_id: user.id,
                    f_name: user.f_name || '',
                    l_name: user.l_name || '',
                    phone: user.phone || '',
                    email: user.email || '',
                    image: user.image || null,
                    created_at: now,
                    updated_at: now,
                },
            });
        }
        return info;
    }
    async getCustomer(req, body, res) {
        const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
        if (!user)
            return res.status(200).json({ status: false, data: { error_code: 404, message: 'User not found' } });
        return res.status(200).json({
            status: true,
            data: {
                first_name: user.f_name,
                last_name: user.l_name,
                email: user.email,
                phone: user.phone,
                password: user.password,
                phone_verified_at: user.is_phone_verified ? user.updated_at : null,
            },
        });
    }
    async externalUpdateCustomer(body) {
        return { status: true, message: 'External customer sync acknowledged' };
    }
    async updateZone(req, zoneHeader, res) {
        const zIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zIds.length) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required'));
        }
        await this.prisma.users.update({
            where: { id: BigInt(req.user.sub) },
            data: { zone_id: zIds[0], updated_at: new Date() },
        });
        return res.status(200).json([]);
    }
    async updateInterest(req, body, moduleId, res) {
        if (!Array.isArray(body?.interest)) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('interest', 'The interest field must be an array.'));
        }
        const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
        if (!user)
            return res.status(404).json((0, api_v1_helpers_1.apiError)('user', 'User not found'));
        const existingModules = (0, api_v1_helpers_1.parseJson)(user.module_ids, []);
        if (moduleId && !existingModules.includes(moduleId))
            existingModules.push(moduleId);
        const existingInterest = (0, api_v1_helpers_1.parseJson)(user.interest, []);
        const mergedInterest = [...new Set([...existingInterest, ...body.interest])];
        await this.prisma.users.update({
            where: { id: user.id },
            data: {
                interest: JSON.stringify(mergedInterest),
                module_ids: JSON.stringify([...new Set(existingModules)]),
                updated_at: new Date(),
            },
        });
        return res.status(200).json({ message: 'Interest updated successfully' });
    }
    async updateFirebaseToken(req, body, res) {
        if (!body?.cm_firebase_token) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('cm_firebase_token', 'The cm firebase token field is required.'));
        }
        await this.prisma.users.update({
            where: { id: BigInt(req.user.sub) },
            data: { cm_firebase_token: String(body.cm_firebase_token), updated_at: new Date() },
        });
        return res.status(200).json({ message: 'Updated successfully' });
    }
    async getSuggestedItems(req, zoneHeader, moduleHeader, res) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('zoneId', 'Zone id is required!'));
        }
        const moduleId = (0, api_v1_helpers_1.parseModuleId)(moduleHeader);
        const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
        const interests = (0, api_v1_helpers_1.parseJson)(user?.interest, []).map((x) => BigInt(x)).filter(Boolean);
        const stores = await this.prisma.stores.findMany({
            where: {
                status: 1,
                zone_id: { in: zoneIds },
                ...(moduleId ? { module_id: moduleId } : {}),
            },
            select: { id: true, name: true, zone_id: true },
        });
        const storeIds = stores.map((s) => s.id);
        const storeMap = new Map(stores.map((s) => [String(s.id), s]));
        const items = storeIds.length
            ? await this.prisma.items.findMany({
                where: {
                    status: 1,
                    store_id: { in: storeIds },
                    ...(moduleId ? { module_id: moduleId } : {}),
                    ...(interests.length ? { category_id: { in: interests } } : {}),
                },
                orderBy: { order_count: 'desc' },
                take: 5,
            })
            : [];
        return res.status(200).json(items.map((it) => (0, api_v1_helpers_1.formatItemForApi)(it, storeMap.get(String(it.store_id)))));
    }
    async reviewReminder(req) {
        const userId = BigInt(req.user.sub);
        const orders = await this.prisma.orders.findMany({
            where: { user_id: userId, order_status: 'delivered', is_guest: 0 },
            orderBy: { id: 'desc' },
            take: 20,
            select: { id: true },
        });
        if (!orders.length)
            return { order_id: null, images: [] };
        const refs = await this.prisma.order_references.findMany({
            where: {
                order_id: { in: orders.map((o) => o.id) },
                is_reviewed: 0,
                is_review_canceled: 0,
            },
        });
        const targetRef = refs[0];
        if (!targetRef)
            return { order_id: null, images: [] };
        const details = await this.prisma.order_details.findMany({
            where: { order_id: targetRef.order_id },
            select: { item_id: true, item_details: true },
        });
        const itemIds = details.map((d) => d.item_id).filter((x) => x !== null);
        const items = itemIds.length
            ? await this.prisma.items.findMany({ where: { id: { in: itemIds } }, select: { id: true, image: true } })
            : [];
        const images = items.map((it) => (0, api_v1_helpers_1.fullUrl)('product', it.image)).filter(Boolean);
        return { order_id: Number(targetRef.order_id), images };
    }
    async reviewReminderCancel(orderId, res) {
        if (!orderId)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('order_id', 'The order id field is required.'));
        await this.prisma.order_references.updateMany({
            where: { order_id: BigInt(orderId) },
            data: { is_review_canceled: 1, updated_at: new Date() },
        });
        return res.status(200).json('success');
    }
    async listConversations(req, limit = '10', offset = '1', type) {
        const take = Math.min(100, Math.max(1, Number(limit) || 10));
        const page = Math.max(1, Number(offset) || 1);
        const sender = await this.ensureUserInfo(BigInt(req.user.sub));
        if (!sender)
            return { type: type ?? null, total_size: 0, limit: take, offset: page, conversations: [] };
        const where = {
            OR: [{ sender_id: sender.id }, { receiver_id: sender.id }],
        };
        if (type) {
            where.AND = [
                {
                    OR: [
                        { receiver_type: type, sender_type: 'customer' },
                        { sender_type: type, receiver_type: 'customer' },
                    ],
                },
            ];
        }
        const [total_size, convs] = await Promise.all([
            this.prisma.conversations.count({ where }),
            this.prisma.conversations.findMany({
                where,
                orderBy: { last_message_time: 'desc' },
                skip: (page - 1) * take,
                take,
            }),
        ]);
        const uiIds = [...new Set(convs.flatMap((c) => [c.sender_id, c.receiver_id]).filter((x) => x !== null && x > 0n))];
        const msgIds = [...new Set(convs.map((c) => c.last_message_id).filter((x) => x !== null))];
        const [uis, msgs] = await Promise.all([
            uiIds.length ? this.prisma.user_infos.findMany({ where: { id: { in: uiIds } } }) : Promise.resolve([]),
            msgIds.length ? this.prisma.messages.findMany({ where: { id: { in: msgIds } } }) : Promise.resolve([]),
        ]);
        const uiMap = new Map(uis.map((u) => [String(u.id), { ...u, image_full_url: (0, api_v1_helpers_1.fullUrl)('profile', u.image) }]));
        const msgMap = new Map(msgs.map((m) => [String(m.id), m]));
        return {
            type: type ?? null,
            total_size,
            limit: take,
            offset: page,
            conversations: convs.map((c) => ({
                ...c,
                sender: c.sender_id ? uiMap.get(String(c.sender_id)) || null : null,
                receiver: c.receiver_id ? uiMap.get(String(c.receiver_id)) || null : null,
                last_message: c.last_message_id ? msgMap.get(String(c.last_message_id)) || null : null,
            })),
        };
    }
    async searchConversations(req, name, limit = '10', offset = '1', res) {
        if (!name)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('name', 'The name field is required.'));
        const all = await this.listConversations(req, '100', '1');
        const q = name.trim().toLowerCase();
        const matched = (all.conversations || []).filter((c) => {
            const sName = `${c.sender?.f_name || ''} ${c.sender?.l_name || ''}`.toLowerCase();
            const rName = `${c.receiver?.f_name || ''} ${c.receiver?.l_name || ''}`.toLowerCase();
            return sName.includes(q) || rName.includes(q);
        });
        const take = Math.min(100, Math.max(1, Number(limit) || 10));
        const page = Math.max(1, Number(offset) || 1);
        return res.status(200).json({
            total_size: matched.length,
            limit: take,
            offset: page,
            conversations: matched.slice((page - 1) * take, page * take),
        });
    }
    async conversationMessages(req, convId, adminId, vendorId, dmId, limit = '10', offset = '1') {
        const take = Math.min(100, Math.max(1, Number(limit) || 10));
        const page = Math.max(1, Number(offset) || 1);
        const user = await this.ensureUserInfo(BigInt(req.user.sub));
        if (!user)
            return { total_size: 0, limit: take, offset: page, status: false, messages: [], conversation: null };
        let conversation = null;
        if (convId && /^\d+$/.test(convId)) {
            conversation = await this.prisma.conversations.findUnique({ where: { id: BigInt(convId) } });
        }
        else if (adminId !== undefined) {
            conversation = await this.prisma.conversations.findFirst({
                where: {
                    OR: [
                        { sender_id: user.id, receiver_id: 0n },
                        { sender_id: 0n, receiver_id: user.id },
                    ],
                },
            });
        }
        else if (vendorId && /^\d+$/.test(vendorId)) {
            const vendorUi = await this.prisma.user_infos.findFirst({ where: { vendor_id: BigInt(vendorId) } });
            if (vendorUi) {
                conversation = await this.prisma.conversations.findFirst({
                    where: {
                        OR: [
                            { sender_id: user.id, receiver_id: vendorUi.id },
                            { sender_id: vendorUi.id, receiver_id: user.id },
                        ],
                    },
                });
            }
        }
        else if (dmId && /^\d+$/.test(dmId)) {
            const dmUi = await this.prisma.user_infos.findFirst({ where: { deliveryman_id: BigInt(dmId) } });
            if (dmUi) {
                conversation = await this.prisma.conversations.findFirst({
                    where: {
                        OR: [
                            { sender_id: user.id, receiver_id: dmUi.id },
                            { sender_id: dmUi.id, receiver_id: user.id },
                        ],
                    },
                });
            }
        }
        if (!conversation) {
            return { total_size: 0, limit: take, offset: page, status: true, messages: [], conversation: null };
        }
        await this.prisma.messages.updateMany({
            where: { conversation_id: conversation.id, sender_id: { not: user.id } },
            data: { is_seen: 1 },
        });
        const [total_size, messages] = await Promise.all([
            this.prisma.messages.count({ where: { conversation_id: conversation.id } }),
            this.prisma.messages.findMany({
                where: { conversation_id: conversation.id },
                orderBy: { id: 'desc' },
                skip: (page - 1) * take,
                take,
            }),
        ]);
        return {
            total_size,
            limit: take,
            offset: page,
            status: true,
            messages: messages.map((m) => ({
                ...m,
                file_full_url: (0, api_v1_helpers_1.parseJson)(m.file, []).map((f) => (0, api_v1_helpers_1.fullUrl)('conversation', typeof f === 'string' ? f : f?.img)),
            })),
            conversation,
        };
    }
    async sendMessage(req, body, files) {
        const sender = await this.ensureUserInfo(BigInt(req.user.sub));
        if (!sender)
            return { status: false, message: 'User not found' };
        const now = new Date();
        const savedFiles = [];
        if (files?.length) {
            const dir = (0, path_1.join)(process.cwd(), 'uploads', 'conversation');
            await (0, promises_1.mkdir)(dir, { recursive: true });
            for (const f of files) {
                const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${(0, path_1.extname)(f.originalname) || '.png'}`;
                await (0, promises_1.writeFile)((0, path_1.join)(dir, name), f.buffer);
                savedFiles.push({ img: name, storage: 'public' });
            }
        }
        let conversation = null;
        let receiverId = 0n;
        const receiverType = body?.receiver_type || 'admin';
        if (body?.conversation_id && /^\d+$/.test(String(body.conversation_id))) {
            conversation = await this.prisma.conversations.findUnique({ where: { id: BigInt(body.conversation_id) } });
        }
        else {
            if (receiverType === 'vendor' && body?.receiver_id) {
                let ui = await this.prisma.user_infos.findFirst({ where: { vendor_id: BigInt(body.receiver_id) } });
                if (!ui) {
                    const vendor = await this.prisma.vendors.findUnique({ where: { id: BigInt(body.receiver_id) } });
                    if (vendor) {
                        ui = await this.prisma.user_infos.create({
                            data: {
                                vendor_id: vendor.id,
                                f_name: vendor.f_name || 'Store',
                                l_name: vendor.l_name || '',
                                phone: vendor.phone || '',
                                email: vendor.email || '',
                                created_at: now,
                                updated_at: now,
                            },
                        });
                    }
                }
                receiverId = ui?.id ?? 0n;
            }
            else if (receiverType === 'delivery_man' && body?.receiver_id) {
                let ui = await this.prisma.user_infos.findFirst({ where: { deliveryman_id: BigInt(body.receiver_id) } });
                if (!ui) {
                    const dm = await this.prisma.delivery_men.findUnique({ where: { id: BigInt(body.receiver_id) } });
                    if (dm) {
                        ui = await this.prisma.user_infos.create({
                            data: {
                                deliveryman_id: dm.id,
                                f_name: dm.f_name || '',
                                l_name: dm.l_name || '',
                                phone: dm.phone || '',
                                email: dm.email || '',
                                image: dm.image || null,
                                created_at: now,
                                updated_at: now,
                            },
                        });
                    }
                }
                receiverId = ui?.id ?? 0n;
            }
            conversation = await this.prisma.conversations.findFirst({
                where: {
                    OR: [
                        { sender_id: sender.id, receiver_id: receiverId },
                        { sender_id: receiverId, receiver_id: sender.id },
                    ],
                },
            });
        }
        if (!conversation) {
            conversation = await this.prisma.conversations.create({
                data: {
                    sender_id: sender.id,
                    sender_type: 'customer',
                    receiver_id: receiverId,
                    receiver_type: receiverType,
                    unread_message_count: 0,
                    last_message_time: now,
                    created_at: now,
                    updated_at: now,
                },
            });
        }
        const msg = await this.prisma.messages.create({
            data: {
                conversation_id: conversation.id,
                sender_id: sender.id,
                message: body?.message || null,
                order_id: body?.order_id && /^\d+$/.test(String(body.order_id)) ? BigInt(body.order_id) : null,
                file: savedFiles.length ? JSON.stringify(savedFiles) : null,
                is_seen: 0,
                created_at: now,
                updated_at: now,
            },
        });
        await this.prisma.conversations.update({
            where: { id: conversation.id },
            data: {
                unread_message_count: (conversation.unread_message_count || 0) + 1,
                last_message_id: msg.id,
                last_message_time: now,
                updated_at: now,
            },
        });
        const details = await this.conversationMessages(req, String(conversation.id), undefined, undefined, undefined, body?.limit || '10', body?.offset || '1');
        return { ...details, message: 'successfully sent!' };
    }
    async pointTransfer(req, body, res) {
        const point = Number(body?.point || 0);
        if (!Number.isInteger(point) || point < 1) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('point', 'The point must be an integer of at least 1.'));
        }
        const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
        const [minRow, rateRow] = await Promise.all([
            this.prisma.business_settings.findFirst({ where: { key: 'loyalty_point_minimum_point' } }),
            this.prisma.business_settings.findFirst({ where: { key: 'loyalty_point_exchange_rate' } }),
        ]);
        const minPoint = Number(minRow?.value || 0);
        const rate = Math.max(1, Number(rateRow?.value || 1));
        if (!user || Number(user.loyalty_point || 0) <= 0 || point < minPoint || point > Number(user.loyalty_point || 0)) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('point', 'Insufficient point'));
        }
        const creditAmount = Number((point / rate).toFixed(2));
        const newWalletBalance = Number(user.wallet_balance || 0) + creditAmount;
        const newLoyaltyBalance = Number(user.loyalty_point || 0) - point;
        const txId = (0, crypto_1.randomUUID)();
        const now = new Date();
        await this.prisma.$transaction([
            this.prisma.users.update({
                where: { id: user.id },
                data: { wallet_balance: newWalletBalance, loyalty_point: newLoyaltyBalance, updated_at: now },
            }),
            this.prisma.wallet_transactions.create({
                data: {
                    user_id: user.id,
                    transaction_id: txId,
                    credit: creditAmount,
                    debit: 0,
                    admin_bonus: 0,
                    balance: newWalletBalance,
                    transaction_type: 'loyalty_point',
                    reference: body?.reference || 'point_to_wallet',
                    created_at: now,
                    updated_at: now,
                },
            }),
            this.prisma.loyalty_point_transactions.create({
                data: {
                    user_id: user.id,
                    transaction_id: txId,
                    credit: 0,
                    debit: point,
                    balance: newLoyaltyBalance,
                    transaction_type: 'point_to_wallet',
                    reference: txId,
                    created_at: now,
                    updated_at: now,
                },
            }),
        ]);
        return res.status(200).json({ message: 'Point to wallet transfer successfully' });
    }
    async getWalletBonuses() {
        const today = new Date();
        return this.prisma.wallet_bonuses.findMany({
            where: {
                status: 1,
                OR: [{ end_date: null }, { end_date: { gte: today } }],
            },
            orderBy: { id: 'desc' },
        });
    }
    async addFund(req, body, res) {
        const amount = Number(body?.amount || 0);
        if (!amount || amount < 1 || !body?.payment_method) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'amount (>= 1) and payment_method are required.'));
        }
        const now = new Date();
        const wp = await this.prisma.wallet_payments.create({
            data: {
                user_id: BigInt(req.user.sub),
                amount,
                payment_status: 'pending',
                payment_method: String(body.payment_method),
                created_at: now,
                updated_at: now,
            },
        });
        const callback = body?.callback || '';
        const redirect_link = `${process.env.APP_URL || 'http://localhost:5000'}/payment-mobile?payment_id=${wp.id}&payment_method=${encodeURIComponent(body.payment_method)}&callback=${encodeURIComponent(callback)}`;
        return res.status(200).json({ redirect_link, wallet_payment_id: Number(wp.id) });
    }
    async transferMartToDrivemond(req, body, res) {
        const amount = Number(body?.amount || 0);
        if (!amount || amount < 1) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('amount', 'amount must be at least 1'));
        }
        const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
        if (!user || Number(user.wallet_balance || 0) < amount) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('insufficient_fund_403', 'You have insufficient balance on wallet'));
        }
        return res.status(403).json((0, api_v1_helpers_1.apiError)('account_not_found_403', 'Drivemond account not found'));
    }
    async transferMartFromDrivemond(body) {
        return { status: false, data: { error_code: 402, message: 'External configuration not active' } };
    }
    async getDmReviews(dmId) {
        const reviews = await this.prisma.d_m_reviews.findMany({
            where: { delivery_man_id: BigInt(dmId), status: 1 },
            orderBy: { id: 'desc' },
        });
        const userIds = [...new Set(reviews.map((r) => r.user_id))];
        const users = userIds.length
            ? await this.prisma.users.findMany({
                where: { id: { in: userIds } },
                select: { id: true, f_name: true, l_name: true, image: true },
            })
            : [];
        const userMap = new Map(users.map((u) => [String(u.id), { ...u, image_full_url: (0, api_v1_helpers_1.fullUrl)('profile', u.image) }]));
        return reviews.map((r) => ({
            ...r,
            attachment: (0, api_v1_helpers_1.parseJson)(r.attachment, []),
            customer: userMap.get(String(r.user_id)) || null,
        }));
    }
    async getDmRating(dmId) {
        const rows = await this.prisma.d_m_reviews.findMany({
            where: { delivery_man_id: BigInt(dmId) },
            select: { rating: true },
        });
        if (!rows.length)
            return 0;
        const sum = rows.reduce((s, r) => s + Number(r.rating || 0), 0);
        return Number((sum / rows.length).toFixed(2));
    }
    async submitDmReview(req, body, files, res) {
        if (!body?.delivery_man_id || !body?.order_id || !body?.comment || body?.rating === undefined) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'delivery_man_id, order_id, comment, and rating are required.'));
        }
        const dm = await this.prisma.delivery_men.findUnique({ where: { id: BigInt(body.delivery_man_id) } });
        if (!dm)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('delivery_man_id', 'Delivery man not found'));
        const dup = await this.prisma.d_m_reviews.findFirst({
            where: {
                delivery_man_id: dm.id,
                user_id: BigInt(req.user.sub),
                order_id: BigInt(body.order_id),
            },
        });
        if (dup)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('review', 'Already submitted'));
        const attachments = [];
        if (files?.length) {
            const dir = (0, path_1.join)(process.cwd(), 'uploads', 'review');
            await (0, promises_1.mkdir)(dir, { recursive: true });
            for (const f of files) {
                const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${(0, path_1.extname)(f.originalname) || '.png'}`;
                await (0, promises_1.writeFile)((0, path_1.join)(dir, name), f.buffer);
                attachments.push(`review/${name}`);
            }
        }
        const now = new Date();
        await this.prisma.d_m_reviews.create({
            data: {
                delivery_man_id: dm.id,
                user_id: BigInt(req.user.sub),
                order_id: BigInt(body.order_id),
                comment: String(body.comment),
                rating: Math.min(5, Math.max(0, Number(body.rating))),
                attachment: JSON.stringify(attachments),
                status: 1,
                created_at: now,
                updated_at: now,
            },
        });
        return res.status(200).json({ message: 'Review submitted successfully' });
    }
    async getDeliveryManLastLocation(orderId, res) {
        if (!orderId || !/^\d+$/.test(String(orderId))) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('order_id', 'The order id field is required.'));
        }
        const order = await this.prisma.orders.findUnique({
            where: { id: BigInt(orderId) },
            select: { delivery_man_id: true },
        });
        if (!order?.delivery_man_id) {
            return res.status(200).json(null);
        }
        const lastData = await this.prisma.delivery_histories.findFirst({
            where: { delivery_man_id: order.delivery_man_id },
            orderBy: { created_at: 'desc' },
        });
        return res.status(200).json(lastData || null);
    }
};
exports.CustomerExtraV1Controller = CustomerExtraV1Controller;
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('customer/get-data'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "getCustomer", null);
__decorate([
    (0, common_1.Post)('customer/external-update-data'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "externalUpdateCustomer", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/update-zone'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "updateZone", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('customer/update-interest'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "updateInterest", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Put)('customer/cm-firebase-token'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "updateFirebaseToken", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/suggested-items'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('zoneid')),
    __param(2, (0, common_1.Headers)('moduleid')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "getSuggestedItems", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/review-reminder'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "reviewReminder", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/review-reminder-cancel'),
    __param(0, (0, common_1.Query)('order_id')),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "reviewReminderCancel", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/message/list'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('offset')),
    __param(3, (0, common_1.Query)('type')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object, String]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "listConversations", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/message/search-list'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('name')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "searchConversations", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/message/details'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('conversation_id')),
    __param(2, (0, common_1.Query)('admin_id')),
    __param(3, (0, common_1.Query)('vendor_id')),
    __param(4, (0, common_1.Query)('delivery_man_id')),
    __param(5, (0, common_1.Query)('limit')),
    __param(6, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "conversationMessages", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('customer/message/send'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FilesInterceptor)('image')),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.UploadedFiles)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Array]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "sendMessage", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('customer/loyalty-point/point-transfer'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "pointTransfer", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('customer/wallet/bonuses'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "getWalletBonuses", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('customer/wallet/add-fund'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "addFund", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('customer/wallet/transfer-mart-to-drivemond'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "transferMartToDrivemond", null);
__decorate([
    (0, common_1.Post)('customer/wallet/transfer-mart-from-drivemond'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "transferMartFromDrivemond", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('delivery-man/reviews/:delivery_man_id'),
    __param(0, (0, common_1.Param)('delivery_man_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "getDmReviews", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Get)('delivery-man/reviews/rating/:delivery_man_id'),
    __param(0, (0, common_1.Param)('delivery_man_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "getDmRating", null);
__decorate([
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, common_1.Post)('delivery-man/reviews/submit'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FilesInterceptor)('attachment')),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.UploadedFiles)()),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Array, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "submitDmReview", null);
__decorate([
    (0, common_1.Get)('delivery-man/last-location'),
    __param(0, (0, common_1.Query)('order_id')),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], CustomerExtraV1Controller.prototype, "getDeliveryManLastLocation", null);
exports.CustomerExtraV1Controller = CustomerExtraV1Controller = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CustomerExtraV1Controller);
//# sourceMappingURL=customer-extra-v1.controller.js.map