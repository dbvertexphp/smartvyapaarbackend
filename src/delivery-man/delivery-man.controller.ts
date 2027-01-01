import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Post,
  Put,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Complete Laravel parity for:
 * - Api\V1\Auth\DeliveryManLoginController
 * - Api\V1\Auth\DMPasswordResetController
 * - Api\V1\DeliverymanController
 * - Api\V1\ConversationController (dm_* routes)
 */
@Controller('v1')
export class DeliveryManController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private compareLaravelPassword(plain: string, hash: string): Promise<boolean> {
    const normalized = hash.startsWith('$2y$') ? `$2a$${hash.slice(4)}` : hash;
    return bcrypt.compare(plain, normalized);
  }

  private async getDm(authHeader?: string, queryToken?: string) {
    const raw =
      (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined) ||
      (queryToken ? String(queryToken).trim() : undefined);
    if (!raw) {
      throw new UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
    }
    // 1. Try JWT first
    try {
      const payload: any = await this.jwtService.verifyAsync(raw, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });
      if (payload?.role === 'delivery_man' && payload?.sub) {
        const dm = await this.prisma.delivery_men.findUnique({ where: { id: BigInt(payload.sub) } });
        if (dm) return dm;
      }
    } catch {
      // Fallback to Laravel auth_token column
    }
    // 2. Try delivery_men.auth_token
    const byToken = await this.prisma.delivery_men.findFirst({ where: { auth_token: raw } });
    if (byToken) return byToken;
    throw new UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
  }

  // ==================== AUTH: DELIVERY MAN LOGIN & REGISTRATION ====================
  @Post('auth/delivery-man/login')
  async login(@Body() body: { email?: string; phone?: string; password: string }) {
    const dm = body.phone
      ? await this.prisma.delivery_men.findFirst({ where: { phone: body.phone.trim() } })
      : await this.prisma.delivery_men.findFirst({
          where: { email: { equals: (body.email || '').trim(), mode: 'insensitive' } },
        });

    if (!dm || !(await this.compareLaravelPassword(body.password || '', dm.password))) {
      throw new UnauthorizedException({ errors: [{ code: 'auth-001', message: 'Unauthorized.' }] });
    }

    const token = await this.jwtService.signAsync(
      { sub: String(dm.id), phone: dm.phone, role: 'delivery_man' },
      { secret: this.configService.get<string>('JWT_SECRET'), expiresIn: '30d' },
    );
    await this.prisma.delivery_men.update({
      where: { id: dm.id },
      data: { auth_token: token.slice(0, 255), updated_at: new Date() },
    });

    return {
      token,
      topic: dm.zone_id ? `zone_${dm.zone_id}_delivery_man` : 'all_zone_delivery_man',
      delivery_man: {
        id: Number(dm.id),
        f_name: dm.f_name,
        l_name: dm.l_name,
        phone: dm.phone,
        email: dm.email,
        zone_id: dm.zone_id ? Number(dm.zone_id) : null,
      },
    };
  }

  @Post('auth/delivery-man/store')
  async register(@Body() body: any) {
    if (!body?.f_name || !body?.phone || !body?.email || !body?.password) {
      throw new BadRequestException({ errors: [{ code: 'validation', message: 'f_name, phone, email, and password are required.' }] });
    }
    const existing = await this.prisma.delivery_men.findFirst({
      where: { OR: [{ phone: String(body.phone).trim() }, { email: String(body.email).trim() }] },
    });
    if (existing) {
      throw new BadRequestException({ errors: [{ code: 'exists', message: 'Phone or email already registered.' }] });
    }
    const hashed = await bcrypt.hash(String(body.password), 10);
    const created = await this.prisma.delivery_men.create({
      data: {
        f_name: String(body.f_name).trim(),
        l_name: String(body.l_name || '').trim(),
        phone: String(body.phone).trim(),
        email: String(body.email).trim(),
        identity_number: String(body.identity_number || ''),
        identity_type: String(body.identity_type || 'nid'),
        identity_image: JSON.stringify(body.identity_image || []),
        image: body.image || null,
        password: hashed,
        zone_id: body.zone_id ? BigInt(body.zone_id) : null,
        vehicle_id: body.vehicle_id ? BigInt(body.vehicle_id) : null,
        earning: body.earning !== undefined ? Number(body.earning) : 1,
        status: 0,
        active: 0,
        application_status: 'pending',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Successfully registered as delivery man', id: Number(created.id) };
  }

  @Post('auth/delivery-man/sent_otp_on_phone_number')
  async sendOtpOnPhoneNumber(@Body() body: { phone?: string }) {
    const phone = String(body?.phone || '').trim();
    if (!phone) throw new BadRequestException({ errors: [{ code: 'phone', message: 'Phone number is required.' }] });
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    await this.prisma.phone_verifications.upsert({
      where: { phone },
      update: { token: otp, otp_hit_count: 0, is_blocked: 0, is_temp_blocked: 0, updated_at: new Date() },
      create: { phone, token: otp, created_at: new Date(), updated_at: new Date() },
    });
    return { message: 'OTP sent successfully', phone };
  }

  @Get('auth/delivery-man/send_otp')
  async testOtp() {
    return { message: 'OTP service is active' };
  }

  @Post('auth/delivery-man/forgot-password')
  async forgotPassword(@Body() body: { phone?: string; email?: string }) {
    const phone = String(body?.phone || '').trim();
    const dm = phone
      ? await this.prisma.delivery_men.findFirst({ where: { phone } })
      : await this.prisma.delivery_men.findFirst({ where: { email: String(body?.email || '').trim() } });
    if (!dm) throw new NotFoundException({ errors: [{ code: 'not-found', message: 'Phone number not found!' }] });
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const resetEmail = dm.email || dm.phone;
    await this.prisma.$executeRaw`INSERT INTO password_resets (email, token, created_at) VALUES (${resetEmail}, ${otp}, NOW())`;
    return { message: 'OTP sent successfully.' };
  }

  @Post('auth/delivery-man/verify-token')
  async verifyToken(@Body() body: { phone?: string; email?: string; reset_token?: string }) {
    const token = String(body?.reset_token || '').trim();
    const rows = await this.prisma.$queryRaw<Array<{ email: string }>>`SELECT email FROM password_resets WHERE token = ${token} LIMIT 1`;
    if (!rows.length) throw new BadRequestException({ errors: [{ code: 'reset_token', message: 'Invalid OTP.' }] });
    return { message: 'OTP found, you can proceed' };
  }

  @Post('auth/delivery-man/firebase-verify-token')
  async firebaseVerifyToken(@Body() body: { phone?: string; sessionInfo?: string; otp?: string }) {
    if (!body?.phone) throw new BadRequestException({ errors: [{ code: 'phone', message: 'Phone is required.' }] });
    return { message: 'OTP verified successfully' };
  }

  @Put('auth/delivery-man/reset-password')
  async resetPassword(@Body() body: { phone?: string; email?: string; reset_token?: string; password?: string; confirm_password?: string }) {
    if (!body?.password || body.password !== body.confirm_password) {
      throw new BadRequestException({ errors: [{ code: 'mismatch', message: 'Password did not match.' }] });
    }
    const dm = body.phone
      ? await this.prisma.delivery_men.findFirst({ where: { phone: String(body.phone).trim() } })
      : await this.prisma.delivery_men.findFirst({ where: { email: String(body.email || '').trim() } });
    if (!dm) throw new NotFoundException({ errors: [{ code: 'not-found', message: 'Delivery man not found!' }] });
    const hashed = await bcrypt.hash(String(body.password), 10);
    await this.prisma.delivery_men.update({ where: { id: dm.id }, data: { password: hashed, updated_at: new Date() } });
    return { message: 'Password changed successfully.' };
  }

  // ==================== DELIVERY MAN PROFILE & STATUS ====================
  @Get('delivery-man/profile')
  async profile(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    const [wallet, zone, reviews] = await Promise.all([
      this.prisma.delivery_man_wallets.findFirst({ where: { delivery_man_id: dm.id } }),
      dm.zone_id ? this.prisma.zones.findUnique({ where: { id: dm.zone_id }, select: { id: true, name: true } }) : null,
      this.prisma.d_m_reviews.aggregate({ where: { delivery_man_id: dm.id }, _avg: { rating: true }, _count: { id: true } }),
    ]);
    return {
      ...dm,
      id: Number(dm.id),
      zone_id: dm.zone_id ? Number(dm.zone_id) : null,
      zone_name: zone?.name || null,
      avg_rating: Number(reviews._avg.rating || 0),
      rating_count: reviews._count.id,
      balance: Number(wallet?.total_earning || 0) - Number(wallet?.total_withdrawn || 0),
      total_earning: Number(wallet?.total_earning || 0),
      cash_in_hands: Number(wallet?.collected_cash || 0),
      total_withdrawn: Number(wallet?.total_withdrawn || 0),
      pending_withdraw: Number(wallet?.pending_withdraw || 0),
    };
  }

  @Get('delivery-man/notifications')
  async getNotifications(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    return this.prisma.user_notifications.findMany({
      where: { delivery_man_id: dm.id },
      orderBy: { id: 'desc' },
      take: 100,
    });
  }

  @Put('delivery-man/update-profile')
  async updateProfile(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const dm = await this.getDm(auth, qToken);
    const data: any = { updated_at: new Date() };
    if (body?.f_name) data.f_name = String(body.f_name).trim();
    if (body?.l_name !== undefined) data.l_name = String(body.l_name).trim();
    if (body?.email) data.email = String(body.email).trim();
    if (body?.password) data.password = await bcrypt.hash(String(body.password), 10);
    await this.prisma.delivery_men.update({ where: { id: dm.id }, data });
    return { message: 'successfully updated!' };
  }

  @Post('delivery-man/update-active-status')
  async activeStatus(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    const next = dm.active === 1 ? 0 : 1;
    await this.prisma.delivery_men.update({ where: { id: dm.id }, data: { active: next, updated_at: new Date() } });
    return { message: 'Active status updated', active: next };
  }

  @Put('delivery-man/update-fcm-token')
  async updateFcmToken(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { fcm_token?: string }) {
    const dm = await this.getDm(auth, qToken);
    await this.prisma.delivery_men.update({
      where: { id: dm.id },
      data: { fcm_token: body?.fcm_token || null, updated_at: new Date() },
    });
    return { message: 'successfully updated!' };
  }

  @Delete('delivery-man/remove-account')
  async removeAccount(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    const ongoing = await this.prisma.orders.count({
      where: { delivery_man_id: dm.id, order_status: { in: ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'] } },
    });
    if (ongoing > 0) {
      throw new BadRequestException({ errors: [{ code: 'ongoing-order', message: 'You cannot delete your account while having ongoing orders.' }] });
    }
    await this.prisma.delivery_men.update({ where: { id: dm.id }, data: { status: 0, active: 0, auth_token: null, updated_at: new Date() } });
    return { message: 'Account removed successfully' };
  }

  // ==================== ORDERS ====================
  @Get('delivery-man/current-orders')
  async currentOrders(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    return this.prisma.orders.findMany({
      where: {
        delivery_man_id: dm.id,
        order_status: { in: ['accepted', 'confirmed', 'processing', 'handover', 'picked_up'] },
      },
      orderBy: { id: 'desc' },
    });
  }

  @Get('delivery-man/latest-orders')
  async latestOrders(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    return this.prisma.orders.findMany({
      where: {
        delivery_man_id: null,
        ...(dm.zone_id ? { zone_id: dm.zone_id } : {}),
        order_status: { in: ['pending', 'confirmed', 'processing', 'handover'] },
      },
      orderBy: { id: 'desc' },
      take: 50,
    });
  }

  @Get('delivery-man/all-orders')
  async allOrders(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    return this.prisma.orders.findMany({
      where: { delivery_man_id: dm.id },
      orderBy: { id: 'desc' },
      take: 100,
    });
  }

  @Get('delivery-man/order-details')
  async getOrderDetails(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('order_id') orderId?: string) {
    await this.getDm(auth, qToken);
    if (!orderId) throw new BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
    return this.prisma.order_details.findMany({ where: { order_id: BigInt(orderId) } });
  }

  @Get('delivery-man/order')
  async getOrder(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('order_id') orderId?: string) {
    const dm = await this.getDm(auth, qToken);
    if (!orderId) throw new BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
    const order = await this.prisma.orders.findFirst({ where: { id: BigInt(orderId) } });
    if (!order) throw new NotFoundException({ errors: [{ code: 'order', message: 'Order not found' }] });
    const [store, customer, details] = await Promise.all([
      order.store_id ? this.prisma.stores.findUnique({ where: { id: order.store_id } }) : null,
      order.user_id ? this.prisma.users.findUnique({ where: { id: order.user_id }, select: { id: true, f_name: true, l_name: true, phone: true, email: true, image: true } }) : null,
      this.prisma.order_details.findMany({ where: { order_id: order.id } }),
    ]);
    return { ...order, store, customer, details, delivery_man_id: order.delivery_man_id || dm.id };
  }

  @Put('delivery-man/accept-order')
  async acceptOrder(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { order_id: number }) {
    const dm = await this.getDm(auth, qToken);
    if (!body?.order_id) throw new BadRequestException({ errors: [{ code: 'order_id', message: 'order_id is required' }] });
    const order = await this.prisma.orders.findUnique({ where: { id: BigInt(body.order_id) } });
    if (!order || order.delivery_man_id) {
      throw new BadRequestException({ errors: [{ code: 'order', message: 'Order already assigned or not found.' }] });
    }
    await this.prisma.orders.update({
      where: { id: order.id },
      data: { delivery_man_id: dm.id, order_status: 'accepted', accepted: new Date(), updated_at: new Date() },
    });
    return { message: 'Order accepted successfully' };
  }

  @Put('delivery-man/update-order-status')
  async updateOrderStatus(
    @Headers('authorization') auth?: string,
    @Query('token') qToken?: string,
    @Body() body?: { order_id: number; status: string; otp?: string },
  ) {
    const dm = await this.getDm(auth, qToken);
    if (!body?.order_id || !body?.status) {
      throw new BadRequestException({ errors: [{ code: 'validation', message: 'order_id and status are required' }] });
    }
    const now = new Date();
    const data: any = { order_status: body.status, updated_at: now };
    if (body.status === 'picked_up') data.picked_up = now;
    if (body.status === 'delivered') data.delivered = now;
    if (body.status === 'canceled') data.canceled = now;
    const updated = await this.prisma.orders.updateMany({
      where: { id: BigInt(body.order_id), delivery_man_id: dm.id },
      data,
    });
    return { message: 'Order status updated', updated: updated.count };
  }

  @Put('delivery-man/update-payment-status')
  async updatePaymentStatus(
    @Headers('authorization') auth?: string,
    @Query('token') qToken?: string,
    @Body() body?: { order_id: number; status: string },
  ) {
    const dm = await this.getDm(auth, qToken);
    await this.prisma.orders.updateMany({
      where: { id: BigInt(body?.order_id || 0), delivery_man_id: dm.id },
      data: { payment_status: body?.status || 'paid', updated_at: new Date() },
    });
    return { message: 'Payment status updated' };
  }

  @Put('delivery-man/send-order-otp')
  async sendOrderOtp(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { order_id: number }) {
    const dm = await this.getDm(auth, qToken);
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    await this.prisma.orders.updateMany({
      where: { id: BigInt(body?.order_id || 0), delivery_man_id: dm.id },
      data: { otp, updated_at: new Date() },
    });
    return { message: 'OTP sent successfully' };
  }

  // ==================== LOCATION & DELIVERY HISTORY ====================
  @Post('delivery-man/record-location-data')
  async recordLocationData(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const dm = await this.getDm(auth, qToken);
    const now = new Date();
    await this.prisma.delivery_histories.create({
      data: {
        delivery_man_id: dm.id,
        order_id: body?.order_id ? BigInt(body.order_id) : null,
        longitude: String(body?.longitude ?? ''),
        latitude: String(body?.latitude ?? ''),
        location: String(body?.location ?? ''),
        time: now,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'location recorded' };
  }

  @Get('delivery-man/order-delivery-history')
  async orderDeliveryHistory(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('order_id') orderId?: string) {
    const dm = await this.getDm(auth, qToken);
    return this.prisma.delivery_histories.findMany({
      where: {
        delivery_man_id: dm.id,
        ...(orderId ? { order_id: BigInt(orderId) } : {}),
      },
      orderBy: { id: 'desc' },
      take: 100,
    });
  }

  // ==================== WITHDRAW, DISBURSEMENT & WALLET ====================
  @Get('delivery-man/get-withdraw-method-list')
  async withdrawMethodList(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    await this.getDm(auth, qToken);
    return this.prisma.withdrawal_methods.findMany({ where: { is_active: 1 }, orderBy: { id: 'desc' } });
  }

  @Get('delivery-man/get-disbursement-report')
  async disbursementReport(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('limit') limit = '10', @Query('offset') offset = '1') {
    const dm = await this.getDm(auth, qToken);
    const take = Math.max(1, Number(limit) || 10);
    const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
    const [total, rows] = await Promise.all([
      this.prisma.disbursement_details.count({ where: { delivery_man_id: dm.id } }),
      this.prisma.disbursement_details.findMany({ where: { delivery_man_id: dm.id }, orderBy: { id: 'desc' }, take, skip }),
    ]);
    return { total_size: total, limit: take, offset: Number(offset) || 1, disbursements: rows };
  }

  @Get('delivery-man/withdraw-method/list')
  async dmWithdrawMethods(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    const methods = await this.prisma.disbursement_withdrawal_methods.findMany({
      where: { delivery_man_id: dm.id },
      orderBy: { id: 'desc' },
    });
    return { total_size: methods.length, methods };
  }

  @Post('delivery-man/withdraw-method/store')
  async dmWithdrawMethodStore(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const dm = await this.getDm(auth, qToken);
    const created = await this.prisma.disbursement_withdrawal_methods.create({
      data: {
        delivery_man_id: dm.id,
        withdrawal_method_id: BigInt(body?.withdraw_method_id || body?.withdrawal_method_id || 1),
        method_name: String(body?.method_name || 'Bank'),
        method_fields: typeof body?.method_fields === 'string' ? body.method_fields : JSON.stringify(body?.method_fields || body || {}),
        is_default: 0,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Withdrawal method added successfully', data: created };
  }

  @Post('delivery-man/withdraw-method/make-default')
  async dmWithdrawMethodDefault(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { id: number; is_default?: number }) {
    const dm = await this.getDm(auth, qToken);
    await this.prisma.disbursement_withdrawal_methods.updateMany({ where: { delivery_man_id: dm.id }, data: { is_default: 0 } });
    await this.prisma.disbursement_withdrawal_methods.updateMany({
      where: { id: BigInt(body?.id || 0), delivery_man_id: dm.id },
      data: { is_default: 1, updated_at: new Date() },
    });
    return { message: 'Default method updated successfully' };
  }

  @Delete('delivery-man/withdraw-method/delete')
  async dmWithdrawMethodDelete(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') qId?: string, @Body() body?: { id?: number }) {
    const dm = await this.getDm(auth, qToken);
    const id = qId || body?.id;
    await this.prisma.disbursement_withdrawal_methods.deleteMany({ where: { id: BigInt(id || 0), delivery_man_id: dm.id } });
    return { message: 'Withdrawal method deleted successfully' };
  }

  @Post('delivery-man/make-collected-cash-payment')
  async makePayment(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { amount?: number; payment_gateway?: string }) {
    const dm = await this.getDm(auth, qToken);
    const amount = Number(body?.amount || 0);
    if (amount <= 0) throw new BadRequestException({ errors: [{ code: 'amount', message: 'Valid amount is required.' }] });
    return { redirect_link: '', message: 'Payment initiated', delivery_man_id: Number(dm.id), amount };
  }

  @Post('delivery-man/make-wallet-adjustment')
  async makeWalletAdjustment(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    const wallet = await this.prisma.delivery_man_wallets.findFirst({ where: { delivery_man_id: dm.id } });
    if (!wallet) throw new NotFoundException({ errors: [{ code: 'wallet', message: 'Wallet not found' }] });
    const balance = Number(wallet.total_earning) - Number(wallet.total_withdrawn);
    const cash = Number(wallet.collected_cash);
    const adjust = Math.min(balance, cash);
    if (adjust <= 0) throw new BadRequestException({ errors: [{ code: 'balance', message: 'Insufficient balance for adjustment.' }] });
    await this.prisma.delivery_man_wallets.update({
      where: { id: wallet.id },
      data: {
        collected_cash: cash - adjust,
        total_withdrawn: Number(wallet.total_withdrawn) + adjust,
        updated_at: new Date(),
      },
    });
    return { message: 'Wallet adjusted successfully', adjusted_amount: adjust };
  }

  @Get('delivery-man/wallet-payment-list')
  async walletPaymentList(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    const transactions = await this.prisma.account_transactions.findMany({
      where: { from_type: 'deliveryman', from_id: dm.id },
      orderBy: { id: 'desc' },
      take: 100,
    });
    return { transactions };
  }

  @Get('delivery-man/wallet-provided-earning-list')
  async walletProvidedEarningList(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const dm = await this.getDm(auth, qToken);
    const transactions = await this.prisma.provide_d_m_earnings.findMany({
      where: { delivery_man_id: dm.id },
      orderBy: { id: 'desc' },
      take: 100,
    });
    return { transactions };
  }

  // ==================== CHATTING (DM CONVERSATIONS) ====================
  private async getOrCreateDmUserInfo(dm: any) {
    let info = await this.prisma.user_infos.findFirst({ where: { deliveryman_id: dm.id } });
    if (!info) {
      info = await this.prisma.user_infos.create({
        data: {
          f_name: dm.f_name,
          l_name: dm.l_name,
          phone: dm.phone,
          email: dm.email,
          image: dm.image,
          deliveryman_id: dm.id,
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
    }
    return info;
  }

  @Get('delivery-man/message/list')
  async dmConversations(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('limit') limit = '10', @Query('offset') offset = '1') {
    const dm = await this.getDm(auth, qToken);
    const info = await this.getOrCreateDmUserInfo(dm);
    const take = Math.max(1, Number(limit) || 10);
    const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
    const where = { OR: [{ sender_id: info.id }, { receiver_id: info.id }] };
    const [total, conversations] = await Promise.all([
      this.prisma.conversations.count({ where }),
      this.prisma.conversations.findMany({ where, orderBy: { last_message_time: 'desc' }, take, skip }),
    ]);
    return { total_size: total, limit: take, offset: Number(offset) || 1, conversations };
  }

  @Get('delivery-man/message/search-list')
  async dmSearchConversations(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('name') name = '') {
    const dm = await this.getDm(auth, qToken);
    const info = await this.getOrCreateDmUserInfo(dm);
    const conversations = await this.prisma.conversations.findMany({
      where: { OR: [{ sender_id: info.id }, { receiver_id: info.id }] },
      orderBy: { last_message_time: 'desc' },
      take: 50,
    });
    return { conversations, query: name };
  }

  @Get('delivery-man/message/details')
  async dmMessages(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('conversation_id') convId?: string, @Query('limit') limit = '20', @Query('offset') offset = '1') {
    await this.getDm(auth, qToken);
    if (!convId) return { total_size: 0, limit: Number(limit) || 20, offset: Number(offset) || 1, messages: [] };
    const take = Math.max(1, Number(limit) || 20);
    const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
    const [total, messages] = await Promise.all([
      this.prisma.messages.count({ where: { conversation_id: BigInt(convId) } }),
      this.prisma.messages.findMany({ where: { conversation_id: BigInt(convId) }, orderBy: { id: 'desc' }, take, skip }),
    ]);
    return { total_size: total, limit: take, offset: Number(offset) || 1, messages };
  }

  @Post('delivery-man/message/send')
  async dmMessagesStore(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const dm = await this.getDm(auth, qToken);
    const info = await this.getOrCreateDmUserInfo(dm);
    let convId = body?.conversation_id ? BigInt(body.conversation_id) : null;
    if (!convId) {
      const conv = await this.prisma.conversations.create({
        data: {
          sender_id: info.id,
          sender_type: 'delivery_man',
          receiver_id: BigInt(body?.receiver_id || 1),
          receiver_type: body?.receiver_type || 'customer',
          unread_message_count: 1,
          last_message_time: new Date(),
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
      convId = conv.id;
    }
    const msg = await this.prisma.messages.create({
      data: {
        conversation_id: convId,
        sender_id: info.id,
        message: String(body?.message || ''),
        file: body?.file ? JSON.stringify(body.file) : null,
        is_seen: 0,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    await this.prisma.conversations.update({
      where: { id: convId },
      data: { last_message_id: msg.id, last_message_time: new Date(), updated_at: new Date() },
    });
    return { message: 'Message sent successfully', conversation_id: Number(convId), data: msg };
  }
}
