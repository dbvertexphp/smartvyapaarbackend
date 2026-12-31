import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join } from 'path';
import { PrismaService } from '../../../prisma/prisma.service';
import { UserAuthGuard } from '../../../user/auth/V1/user-auth.guard';
import {
  apiError,
  formatItemForApi,
  fullUrl,
  parseJson,
  parseModuleId,
  parseZoneIds,
} from '../common/api-v1.helpers';

/**
 * Full Laravel parity for Customer-facing routes not in CustomerController / CartV1Controller:
 * - CustomerController: get-data, external-update-data, update-zone, update-interest,
 *   cm-firebase-token, suggested-items, review-reminder, review-reminder-cancel
 * - ConversationController (customer): message/list, message/search-list, message/details, message/send
 * - LoyaltyPointController: loyalty-point/point-transfer
 * - WalletController: wallet/bonuses, wallet/add-fund, wallet/transfer-mart-to-drivemond, wallet/transfer-mart-from-drivemond
 * - DeliveryManReviewController (customer): delivery-man/reviews/:id, delivery-man/reviews/rating/:id, delivery-man/reviews/submit
 */
@Controller('v1')
export class CustomerExtraV1Controller {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureUserInfo(userId: bigint) {
    let info = await this.prisma.user_infos.findFirst({ where: { user_id: userId } });
    if (!info) {
      const user = await this.prisma.users.findUnique({ where: { id: userId } });
      if (!user) return null;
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

  // ==================== CUSTOMER EXTRAS ====================
  @UseGuards(UserAuthGuard)
  @Post('customer/get-data')
  async getCustomer(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
    if (!user) return res.status(200).json({ status: false, data: { error_code: 404, message: 'User not found' } });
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

  @Post('customer/external-update-data')
  async externalUpdateCustomer(@Body() body: any) {
    return { status: true, message: 'External customer sync acknowledged' };
  }

  @UseGuards(UserAuthGuard)
  @Get('customer/update-zone')
  async updateZone(@Req() req: any, @Headers('zoneid') zoneHeader?: string, @Res() res?: Response) {
    const zIds = parseZoneIds(zoneHeader);
    if (!zIds.length) {
      return res!.status(403).json(apiError('zoneId', 'Zone id is required'));
    }
    await this.prisma.users.update({
      where: { id: BigInt(req.user.sub) },
      data: { zone_id: zIds[0], updated_at: new Date() },
    });
    return res!.status(200).json([]);
  }

  @UseGuards(UserAuthGuard)
  @Post('customer/update-interest')
  async updateInterest(
    @Req() req: any,
    @Body() body: any,
    @Headers('moduleid') moduleId?: string,
    @Res() res?: Response,
  ) {
    if (!Array.isArray(body?.interest)) {
      return res!.status(403).json(apiError('interest', 'The interest field must be an array.'));
    }
    const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
    if (!user) return res!.status(404).json(apiError('user', 'User not found'));

    const existingModules = parseJson<any[]>(user.module_ids, []);
    if (moduleId && !existingModules.includes(moduleId)) existingModules.push(moduleId);

    const existingInterest = parseJson<any[]>(user.interest, []);
    const mergedInterest = [...new Set([...existingInterest, ...body.interest])];

    await this.prisma.users.update({
      where: { id: user.id },
      data: {
        interest: JSON.stringify(mergedInterest),
        module_ids: JSON.stringify([...new Set(existingModules)]),
        updated_at: new Date(),
      },
    });
    return res!.status(200).json({ message: 'Interest updated successfully' });
  }

  @UseGuards(UserAuthGuard)
  @Put('customer/cm-firebase-token')
  async updateFirebaseToken(@Req() req: any, @Body() body: any, @Res() res: Response) {
    if (!body?.cm_firebase_token) {
      return res.status(403).json(apiError('cm_firebase_token', 'The cm firebase token field is required.'));
    }
    await this.prisma.users.update({
      where: { id: BigInt(req.user.sub) },
      data: { cm_firebase_token: String(body.cm_firebase_token), updated_at: new Date() },
    });
    return res.status(200).json({ message: 'Updated successfully' });
  }

  @UseGuards(UserAuthGuard)
  @Get('customer/suggested-items')
  async getSuggestedItems(
    @Req() req: any,
    @Headers('zoneid') zoneHeader?: string,
    @Headers('moduleid') moduleHeader?: string,
    @Res() res?: Response,
  ) {
    const zoneIds = parseZoneIds(zoneHeader);
    if (!zoneIds.length) {
      return res!.status(403).json(apiError('zoneId', 'Zone id is required!'));
    }
    const moduleId = parseModuleId(moduleHeader);
    const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
    const interests = parseJson<any[]>(user?.interest, []).map((x) => BigInt(x)).filter(Boolean);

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

    return res!.status(200).json(items.map((it) => formatItemForApi(it, storeMap.get(String(it.store_id)))));
  }

  @UseGuards(UserAuthGuard)
  @Get('customer/review-reminder')
  async reviewReminder(@Req() req: any) {
    const userId = BigInt(req.user.sub);
    const orders = await this.prisma.orders.findMany({
      where: { user_id: userId, order_status: 'delivered', is_guest: 0 },
      orderBy: { id: 'desc' },
      take: 20,
      select: { id: true },
    });
    if (!orders.length) return { order_id: null, images: [] };

    const refs = await this.prisma.order_references.findMany({
      where: {
        order_id: { in: orders.map((o) => o.id) },
        is_reviewed: 0,
        is_review_canceled: 0,
      },
    });
    const targetRef = refs[0];
    if (!targetRef) return { order_id: null, images: [] };

    const details = await this.prisma.order_details.findMany({
      where: { order_id: targetRef.order_id },
      select: { item_id: true, item_details: true },
    });
    const itemIds = details.map((d) => d.item_id).filter((x): x is bigint => x !== null);
    const items = itemIds.length
      ? await this.prisma.items.findMany({ where: { id: { in: itemIds } }, select: { id: true, image: true } })
      : [];
    const images = items.map((it) => fullUrl('product', it.image)).filter(Boolean);

    return { order_id: Number(targetRef.order_id), images };
  }

  @UseGuards(UserAuthGuard)
  @Get('customer/review-reminder-cancel')
  async reviewReminderCancel(@Query('order_id') orderId?: string, @Res() res?: Response) {
    if (!orderId) return res!.status(403).json(apiError('order_id', 'The order id field is required.'));
    await this.prisma.order_references.updateMany({
      where: { order_id: BigInt(orderId) },
      data: { is_review_canceled: 1, updated_at: new Date() },
    });
    return res!.status(200).json('success');
  }

  // ==================== CONVERSATIONS / CHAT (ConversationController) ====================
  @UseGuards(UserAuthGuard)
  @Get('customer/message/list')
  async listConversations(
    @Req() req: any,
    @Query('limit') limit = '10',
    @Query('offset') offset = '1',
    @Query('type') type?: string,
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 10));
    const page = Math.max(1, Number(offset) || 1);
    const sender = await this.ensureUserInfo(BigInt(req.user.sub));
    if (!sender) return { type: type ?? null, total_size: 0, limit: take, offset: page, conversations: [] };

    const where: any = {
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

    const uiIds = [...new Set(convs.flatMap((c) => [c.sender_id, c.receiver_id]).filter((x): x is bigint => x !== null && x > 0n))];
    const msgIds = [...new Set(convs.map((c) => c.last_message_id).filter((x): x is bigint => x !== null))];
    const [uis, msgs] = await Promise.all([
      uiIds.length ? this.prisma.user_infos.findMany({ where: { id: { in: uiIds } } }) : Promise.resolve([]),
      msgIds.length ? this.prisma.messages.findMany({ where: { id: { in: msgIds } } }) : Promise.resolve([]),
    ]);
    const uiMap = new Map(uis.map((u) => [String(u.id), { ...u, image_full_url: fullUrl('profile', u.image) }]));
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

  @UseGuards(UserAuthGuard)
  @Get('customer/message/search-list')
  async searchConversations(
    @Req() req: any,
    @Query('name') name?: string,
    @Query('limit') limit = '10',
    @Query('offset') offset = '1',
    @Res() res?: Response,
  ) {
    if (!name) return res!.status(403).json(apiError('name', 'The name field is required.'));
    const all = await this.listConversations(req, '100', '1');
    const q = name.trim().toLowerCase();
    const matched = (all.conversations || []).filter((c: any) => {
      const sName = `${c.sender?.f_name || ''} ${c.sender?.l_name || ''}`.toLowerCase();
      const rName = `${c.receiver?.f_name || ''} ${c.receiver?.l_name || ''}`.toLowerCase();
      return sName.includes(q) || rName.includes(q);
    });
    const take = Math.min(100, Math.max(1, Number(limit) || 10));
    const page = Math.max(1, Number(offset) || 1);
    return res!.status(200).json({
      total_size: matched.length,
      limit: take,
      offset: page,
      conversations: matched.slice((page - 1) * take, page * take),
    });
  }

  @UseGuards(UserAuthGuard)
  @Get('customer/message/details')
  async conversationMessages(
    @Req() req: any,
    @Query('conversation_id') convId?: string,
    @Query('admin_id') adminId?: string,
    @Query('vendor_id') vendorId?: string,
    @Query('delivery_man_id') dmId?: string,
    @Query('limit') limit = '10',
    @Query('offset') offset = '1',
  ) {
    const take = Math.min(100, Math.max(1, Number(limit) || 10));
    const page = Math.max(1, Number(offset) || 1);
    const user = await this.ensureUserInfo(BigInt(req.user.sub));
    if (!user) return { total_size: 0, limit: take, offset: page, status: false, messages: [], conversation: null };

    let conversation: any = null;
    if (convId && /^\d+$/.test(convId)) {
      conversation = await this.prisma.conversations.findUnique({ where: { id: BigInt(convId) } });
    } else if (adminId !== undefined) {
      conversation = await this.prisma.conversations.findFirst({
        where: {
          OR: [
            { sender_id: user.id, receiver_id: 0n },
            { sender_id: 0n, receiver_id: user.id },
          ],
        },
      });
    } else if (vendorId && /^\d+$/.test(vendorId)) {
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
    } else if (dmId && /^\d+$/.test(dmId)) {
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
        file_full_url: parseJson<any[]>(m.file, []).map((f) => fullUrl('conversation', typeof f === 'string' ? f : f?.img)),
      })),
      conversation,
    };
  }

  @UseGuards(UserAuthGuard)
  @Post('customer/message/send')
  @UseInterceptors(FilesInterceptor('image'))
  async sendMessage(
    @Req() req: any,
    @Body() body: any,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    const sender = await this.ensureUserInfo(BigInt(req.user.sub));
    if (!sender) return { status: false, message: 'User not found' };

    const now = new Date();
    const savedFiles: Array<{ img: string; storage: string }> = [];
    if (files?.length) {
      const dir = join(process.cwd(), 'uploads', 'conversation');
      await mkdir(dir, { recursive: true });
      for (const f of files) {
        const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${extname(f.originalname) || '.png'}`;
        await writeFile(join(dir, name), f.buffer);
        savedFiles.push({ img: name, storage: 'public' });
      }
    }

    let conversation: any = null;
    let receiverId = 0n;
    const receiverType = body?.receiver_type || 'admin';

    if (body?.conversation_id && /^\d+$/.test(String(body.conversation_id))) {
      conversation = await this.prisma.conversations.findUnique({ where: { id: BigInt(body.conversation_id) } });
    } else {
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
      } else if (receiverType === 'delivery_man' && body?.receiver_id) {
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

  // ==================== LOYALTY POINT TRANSFER ====================
  @UseGuards(UserAuthGuard)
  @Post('customer/loyalty-point/point-transfer')
  async pointTransfer(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const point = Number(body?.point || 0);
    if (!Number.isInteger(point) || point < 1) {
      return res.status(403).json(apiError('point', 'The point must be an integer of at least 1.'));
    }
    const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
    const [minRow, rateRow] = await Promise.all([
      this.prisma.business_settings.findFirst({ where: { key: 'loyalty_point_minimum_point' } }),
      this.prisma.business_settings.findFirst({ where: { key: 'loyalty_point_exchange_rate' } }),
    ]);
    const minPoint = Number(minRow?.value || 0);
    const rate = Math.max(1, Number(rateRow?.value || 1));

    if (!user || Number(user.loyalty_point || 0) <= 0 || point < minPoint || point > Number(user.loyalty_point || 0)) {
      return res.status(403).json(apiError('point', 'Insufficient point'));
    }

    const creditAmount = Number((point / rate).toFixed(2));
    const newWalletBalance = Number(user.wallet_balance || 0) + creditAmount;
    const newLoyaltyBalance = Number(user.loyalty_point || 0) - point;
    const txId = randomUUID();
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

  // ==================== WALLET EXTRAS ====================
  @UseGuards(UserAuthGuard)
  @Get('customer/wallet/bonuses')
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

  @UseGuards(UserAuthGuard)
  @Post('customer/wallet/add-fund')
  async addFund(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const amount = Number(body?.amount || 0);
    if (!amount || amount < 1 || !body?.payment_method) {
      return res.status(403).json(apiError('validation', 'amount (>= 1) and payment_method are required.'));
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

  @UseGuards(UserAuthGuard)
  @Post('customer/wallet/transfer-mart-to-drivemond')
  async transferMartToDrivemond(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const amount = Number(body?.amount || 0);
    if (!amount || amount < 1) {
      return res.status(403).json(apiError('amount', 'amount must be at least 1'));
    }
    const user = await this.prisma.users.findUnique({ where: { id: BigInt(req.user.sub) } });
    if (!user || Number(user.wallet_balance || 0) < amount) {
      return res.status(403).json(apiError('insufficient_fund_403', 'You have insufficient balance on wallet'));
    }
    return res.status(403).json(apiError('account_not_found_403', 'Drivemond account not found'));
  }

  @Post('customer/wallet/transfer-mart-from-drivemond')
  async transferMartFromDrivemond(@Body() body: any) {
    return { status: false, data: { error_code: 402, message: 'External configuration not active' } };
  }

  // ==================== DELIVERY MAN REVIEWS (Customer-facing) ====================
  @UseGuards(UserAuthGuard)
  @Get('delivery-man/reviews/:delivery_man_id')
  async getDmReviews(@Param('delivery_man_id') dmId: string) {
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
    const userMap = new Map(users.map((u) => [String(u.id), { ...u, image_full_url: fullUrl('profile', u.image) }]));
    return reviews.map((r) => ({
      ...r,
      attachment: parseJson(r.attachment, []),
      customer: userMap.get(String(r.user_id)) || null,
    }));
  }

  @UseGuards(UserAuthGuard)
  @Get('delivery-man/reviews/rating/:delivery_man_id')
  async getDmRating(@Param('delivery_man_id') dmId: string) {
    const rows = await this.prisma.d_m_reviews.findMany({
      where: { delivery_man_id: BigInt(dmId) },
      select: { rating: true },
    });
    if (!rows.length) return 0;
    const sum = rows.reduce((s, r) => s + Number(r.rating || 0), 0);
    return Number((sum / rows.length).toFixed(2));
  }

  @UseGuards(UserAuthGuard)
  @Post('delivery-man/reviews/submit')
  @UseInterceptors(FilesInterceptor('attachment'))
  async submitDmReview(
    @Req() req: any,
    @Body() body: any,
    @UploadedFiles() files?: Express.Multer.File[],
    @Res() res?: Response,
  ) {
    if (!body?.delivery_man_id || !body?.order_id || !body?.comment || body?.rating === undefined) {
      return res!.status(403).json(apiError('validation', 'delivery_man_id, order_id, comment, and rating are required.'));
    }
    const dm = await this.prisma.delivery_men.findUnique({ where: { id: BigInt(body.delivery_man_id) } });
    if (!dm) return res!.status(403).json(apiError('delivery_man_id', 'Delivery man not found'));

    const dup = await this.prisma.d_m_reviews.findFirst({
      where: {
        delivery_man_id: dm.id,
        user_id: BigInt(req.user.sub),
        order_id: BigInt(body.order_id),
      },
    });
    if (dup) return res!.status(403).json(apiError('review', 'Already submitted'));

    const attachments: string[] = [];
    if (files?.length) {
      const dir = join(process.cwd(), 'uploads', 'review');
      await mkdir(dir, { recursive: true });
      for (const f of files) {
        const name = `${Date.now()}-${Math.round(Math.random() * 1e6)}${extname(f.originalname) || '.png'}`;
        await writeFile(join(dir, name), f.buffer);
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
    return res!.status(200).json({ message: 'Review submitted successfully' });
  }

  @Get('delivery-man/last-location')
  async getDeliveryManLastLocation(@Query('order_id') orderId: string, @Res() res: Response) {
    if (!orderId || !/^\d+$/.test(String(orderId))) {
      return res.status(403).json(apiError('order_id', 'The order id field is required.'));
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
}
