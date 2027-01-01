import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../../prisma/prisma.service';
import { VendorV1Helper } from './vendor-v1.helper';

/**
 * Complete Laravel parity for Vendor catalog & operations:
 * - CouponController (8 routes)
 * - AdvertisementController (7 routes)
 * - AddOnController (5 routes)
 * - BannerController (5 routes)
 * - DeliveryManController (7 routes)
 * - ItemController (14 routes)
 * - POSController (3 routes)
 */
@Controller('v1/vendor')
export class VendorCatalogV1Controller {
  constructor(
    private readonly prisma: PrismaService,
    private readonly helper: VendorV1Helper,
  ) {}

  // ==================== 1. COUPONS ====================
  @Get('coupon/list')
  async couponList(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return [];
    return this.prisma.coupons.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
  }

  @Get('coupon/view')
  async couponView(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('coupon_id') couponId?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !couponId) throw new BadRequestException({ errors: [{ code: 'coupon_id', message: 'coupon_id is required' }] });
    return this.prisma.coupons.findFirst({ where: { id: BigInt(couponId), store_id: store.id } });
  }

  @Get('coupon/view-without-translate')
  async couponViewRaw(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('coupon_id') couponId?: string) {
    return this.couponView(auth, qToken, couponId);
  }

  @Post('coupon/store')
  async couponStore(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const created = await this.prisma.coupons.create({
      data: {
        title: String(body?.title || 'Coupon'),
        code: String(body?.code || `CPN${Date.now()}`),
        start_date: body?.start_date ? new Date(body.start_date) : new Date(),
        expire_date: body?.expire_date ? new Date(body.expire_date) : new Date(Date.now() + 30 * 86400_000),
        min_purchase: Number(body?.min_purchase || 0),
        max_discount: Number(body?.max_discount || 0),
        discount: Number(body?.discount || 0),
        discount_type: String(body?.discount_type || 'percent'),
        coupon_type: String(body?.coupon_type || 'store_wise'),
        limit: body?.limit ? Number(body.limit) : null,
        status: 1,
        created_by: 'store',
        store_id: store.id,
        module_id: store.module_id,
        data: JSON.stringify([String(store.id)]),
        customer_id: JSON.stringify(['all']),
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Coupon added successfully', data: created };
  }

  @Post('coupon/update')
  async couponUpdate(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !body?.coupon_id) throw new BadRequestException({ errors: [{ code: 'coupon_id', message: 'coupon_id is required' }] });
    await this.prisma.coupons.updateMany({
      where: { id: BigInt(body.coupon_id), store_id: store.id },
      data: {
        ...(body.title !== undefined ? { title: String(body.title) } : {}),
        ...(body.code !== undefined ? { code: String(body.code) } : {}),
        ...(body.discount !== undefined ? { discount: Number(body.discount) } : {}),
        ...(body.discount_type !== undefined ? { discount_type: String(body.discount_type) } : {}),
        ...(body.min_purchase !== undefined ? { min_purchase: Number(body.min_purchase) } : {}),
        ...(body.max_discount !== undefined ? { max_discount: Number(body.max_discount) } : {}),
        updated_at: new Date(),
      },
    });
    return { message: 'Coupon updated successfully' };
  }

  @Post('coupon/status')
  async couponStatus(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { coupon_id: number; status: number }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !body?.coupon_id) throw new BadRequestException({ errors: [{ code: 'coupon_id', message: 'coupon_id is required' }] });
    await this.prisma.coupons.updateMany({
      where: { id: BigInt(body.coupon_id), store_id: store.id },
      data: { status: Number(body.status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Coupon status updated' };
  }

  @Post('coupon/delete')
  async couponDelete(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { coupon_id: number }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !body?.coupon_id) throw new BadRequestException({ errors: [{ code: 'coupon_id', message: 'coupon_id is required' }] });
    await this.prisma.coupons.deleteMany({ where: { id: BigInt(body.coupon_id), store_id: store.id } });
    return { message: 'Coupon deleted successfully' };
  }

  @Post('coupon/search')
  async couponSearch(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { search?: string }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return [];
    const q = String(body?.search || '').trim();
    return this.prisma.coupons.findMany({
      where: {
        store_id: store.id,
        ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] } : {}),
      },
      orderBy: { id: 'desc' },
    });
  }

  // ==================== 2. ADVERTISEMENT ====================
  @Get('advertisement')
  async adList(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('limit') limit = '25', @Query('offset') offset = '1') {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return { total_size: 0, limit: Number(limit), offset: Number(offset), advertisements: [] };
    const take = Math.max(1, Number(limit) || 25);
    const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
    const [total, advertisements] = await Promise.all([
      this.prisma.advertisements.count({ where: { store_id: store.id } }),
      this.prisma.advertisements.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take, skip }),
    ]);
    return { total_size: total, limit: take, offset: Number(offset) || 1, advertisements };
  }

  @Get('advertisement/details/:id')
  async adShow(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Param('id') id?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const ad = await this.prisma.advertisements.findFirst({ where: { id: BigInt(id || 0), store_id: store.id } });
    if (!ad) throw new NotFoundException({ errors: [{ code: 'ad', message: 'Advertisement not found' }] });
    return ad;
  }

  @Post('advertisement/store')
  async adStore(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const created = await this.prisma.advertisements.create({
      data: {
        store_id: store.id,
        module_id: store.module_id,
        add_type: String(body?.advertisement_type || body?.add_type || 'store_promotion'),
        title: String(body?.title || ''),
        description: String(body?.description || ''),
        start_date: body?.start_date ? new Date(body.start_date) : new Date(),
        end_date: body?.end_date ? new Date(body.end_date) : new Date(Date.now() + 7 * 86400_000),
        status: 'pending',
        created_by_id: store.vendor_id,
        created_by_type: 'App\\Models\\Vendor',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Advertisement created successfully', data: created };
  }

  @Post('advertisement/update/:id')
  async adUpdate(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Param('id') id?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    await this.prisma.advertisements.updateMany({
      where: { id: BigInt(id || 0), store_id: store.id },
      data: {
        ...(body?.title !== undefined ? { title: String(body.title) } : {}),
        ...(body?.description !== undefined ? { description: String(body.description) } : {}),
        updated_at: new Date(),
      },
    });
    return { message: 'Advertisement updated successfully' };
  }

  @Put('advertisement/status')
  async adStatus(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { id: number; status: string; pause_note?: string }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    await this.prisma.advertisements.updateMany({
      where: { id: BigInt(body?.id || 0), store_id: store.id },
      data: { status: body?.status || 'paused', pause_note: body?.pause_note || null, updated_at: new Date() },
    });
    return { message: 'Advertisement status updated' };
  }

  @Delete('advertisement/delete/:id')
  async adDestroy(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Param('id') id?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    await this.prisma.advertisements.deleteMany({ where: { id: BigInt(id || 0), store_id: store.id } });
    return { message: 'Advertisement deleted successfully' };
  }

  @Post('advertisement/copy-add-post')
  async adCopy(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    return this.adStore(auth, qToken, body);
  }

  // ==================== 3. ADDONS ====================
  @Get('addon')
  async addonList(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return [];
    return this.prisma.add_ons.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
  }

  @Post('addon/store')
  async addonStore(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const created = await this.prisma.add_ons.create({
      data: {
        name: String(body?.name || 'Addon'),
        price: Number(body?.price || 0),
        store_id: store.id,
        status: 1,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Addon added successfully', data: created };
  }

  @Put('addon/update')
  async addonUpdate(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !body?.id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    await this.prisma.add_ons.updateMany({
      where: { id: BigInt(body.id), store_id: store.id },
      data: {
        ...(body.name !== undefined ? { name: String(body.name) } : {}),
        ...(body.price !== undefined ? { price: Number(body.price) } : {}),
        updated_at: new Date(),
      },
    });
    return { message: 'Addon updated successfully' };
  }

  @Get('addon/status')
  async addonStatus(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') id?: string, @Query('status') status?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    await this.prisma.add_ons.updateMany({
      where: { id: BigInt(id), store_id: store.id },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Addon status updated' };
  }

  @Delete('addon/delete')
  async addonDelete(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') qId?: string, @Body() body?: { id?: number }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    await this.prisma.add_ons.deleteMany({ where: { id: BigInt(qId || body?.id || 0), store_id: store.id } });
    return { message: 'Addon deleted successfully' };
  }

  // ==================== 4. BANNERS ====================
  @Get('banner')
  async bannerList(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return [];
    return this.prisma.banners.findMany({
      where: { type: 'store_wise', data: String(store.id) },
      orderBy: { id: 'desc' },
    });
  }

  @Post('banner/store')
  async bannerStore(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const created = await this.prisma.banners.create({
      data: {
        title: String(body?.title || 'Store Banner'),
        type: 'store_wise',
        image: body?.image || null,
        data: String(store.id),
        zone_id: store.zone_id ?? BigInt(1),
        module_id: store.module_id,
        default_link: body?.default_link || null,
        status: 1,
        created_by: 'store',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Banner added successfully', data: created };
  }

  @Put('banner/update')
  async bannerUpdate(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !body?.id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    await this.prisma.banners.updateMany({
      where: { id: BigInt(body.id), data: String(store.id) },
      data: {
        ...(body.title !== undefined ? { title: String(body.title) } : {}),
        ...(body.default_link !== undefined ? { default_link: body.default_link } : {}),
        updated_at: new Date(),
      },
    });
    return { message: 'Banner updated successfully' };
  }

  @Get('banner/status')
  async bannerStatus(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') id?: string, @Query('status') status?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    await this.prisma.banners.updateMany({
      where: { id: BigInt(id), data: String(store.id) },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Banner status updated' };
  }

  @Delete('banner/delete')
  async bannerDelete(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') qId?: string, @Body() body?: { id?: number }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    await this.prisma.banners.deleteMany({ where: { id: BigInt(qId || body?.id || 0), data: String(store.id) } });
    return { message: 'Banner deleted successfully' };
  }

  // ==================== 5. STORE DELIVERY MAN ====================
  @Get('delivery-man/list')
  async dmList(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return [];
    return this.prisma.delivery_men.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
  }

  @Post('delivery-man/store')
  async dmStore(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const created = await this.prisma.delivery_men.create({
      data: {
        f_name: String(body?.f_name || ''),
        l_name: String(body?.l_name || ''),
        phone: String(body?.phone || ''),
        email: String(body?.email || ''),
        identity_number: String(body?.identity_number || ''),
        identity_type: String(body?.identity_type || 'nid'),
        password: await bcrypt.hash(String(body?.password || '12345678'), 10),
        zone_id: store.zone_id,
        store_id: store.id,
        type: 'restaurant_wise',
        earning: 0,
        status: 1,
        active: 1,
        application_status: 'approved',
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Deliveryman added successfully', data: created };
  }

  @Get('delivery-man/preview')
  async dmPreview(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') id?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    return this.prisma.delivery_men.findFirst({ where: { id: BigInt(id), store_id: store.id } });
  }

  @Get('delivery-man/status')
  async dmStatus(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') id?: string, @Query('status') status?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    await this.prisma.delivery_men.updateMany({
      where: { id: BigInt(id), store_id: store.id },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Deliveryman status updated' };
  }

  @Post('delivery-man/update/:id')
  async dmUpdate(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Param('id') id?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const data: any = { updated_at: new Date() };
    if (body?.f_name) data.f_name = String(body.f_name);
    if (body?.l_name !== undefined) data.l_name = String(body.l_name);
    if (body?.phone) data.phone = String(body.phone);
    if (body?.email) data.email = String(body.email);
    if (body?.password) data.password = await bcrypt.hash(String(body.password), 10);
    await this.prisma.delivery_men.updateMany({ where: { id: BigInt(id || 0), store_id: store.id }, data });
    return { message: 'Deliveryman updated successfully' };
  }

  @Delete('delivery-man/delete')
  async dmDelete(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') qId?: string, @Body() body?: { id?: number }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    await this.prisma.delivery_men.deleteMany({ where: { id: BigInt(qId || body?.id || 0), store_id: store.id } });
    return { message: 'Deliveryman deleted successfully' };
  }

  @Post('delivery-man/search')
  async dmSearch(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { search?: string }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return [];
    const q = String(body?.search || '').trim();
    return this.prisma.delivery_men.findMany({
      where: {
        store_id: store.id,
        ...(q ? { OR: [{ f_name: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }] } : {}),
      },
      orderBy: { id: 'desc' },
    });
  }

  // ==================== 6. ITEMS ====================
  @Post('item/store')
  async itemStore(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const catId = Number(body?.category_id || 1);
    const created = await this.prisma.items.create({
      data: {
        name: String(body?.name || 'Item'),
        description: String(body?.description || ''),
        image: body?.image || null,
        category_id: BigInt(catId),
        category_ids: JSON.stringify([{ id: String(catId), position: 1 }]),
        variations: typeof body?.variations === 'string' ? body.variations : JSON.stringify(body?.variations || []),
        add_ons: typeof body?.add_ons === 'string' ? body.add_ons : JSON.stringify(body?.add_ons || []),
        attributes: typeof body?.attributes === 'string' ? body.attributes : JSON.stringify(body?.attributes || []),
        choice_options: typeof body?.choice_options === 'string' ? body.choice_options : JSON.stringify(body?.choice_options || []),
        price: Number(body?.price || 0),
        tax: Number(body?.tax || 0),
        tax_type: String(body?.tax_type || 'percent'),
        discount: Number(body?.discount || 0),
        discount_type: String(body?.discount_type || 'percent'),
        veg: Number(body?.veg || 0),
        stock: Number(body?.stock || 0),
        status: 1,
        store_id: store.id,
        module_id: store.module_id,
        created_at: new Date(),
        updated_at: new Date(),
      },
    });
    return { message: 'Item added successfully', data: created };
  }

  @Put('item/update')
  async itemUpdate(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !body?.id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    const data: any = { updated_at: new Date() };
    if (body.name !== undefined) data.name = String(body.name);
    if (body.description !== undefined) data.description = String(body.description);
    if (body.price !== undefined) data.price = Number(body.price);
    if (body.discount !== undefined) data.discount = Number(body.discount);
    if (body.stock !== undefined) data.stock = Number(body.stock);
    await this.prisma.items.updateMany({ where: { id: BigInt(body.id), store_id: store.id }, data });
    return { message: 'Item updated successfully' };
  }

  @Delete('item/delete')
  async itemDelete(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') qId?: string, @Body() body?: { id?: number }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    await this.prisma.items.deleteMany({ where: { id: BigInt(qId || body?.id || 0), store_id: store.id } });
    return { message: 'Item deleted successfully' };
  }

  @Get('item/status')
  async itemStatus(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') id?: string, @Query('status') status?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    await this.prisma.items.updateMany({
      where: { id: BigInt(id), store_id: store.id },
      data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Item status updated' };
  }

  @Get('item/details/:id')
  async itemDetails(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Param('id') id?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const item = await this.prisma.items.findFirst({ where: { id: BigInt(id || 0), store_id: store.id } });
    if (!item) throw new NotFoundException({ errors: [{ code: 'item', message: 'Item not found' }] });
    return item;
  }

  @Post('item/search')
  async itemSearch(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { name?: string }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return { total_size: 0, items: [] };
    const name = String(body?.name || '').trim();
    const items = await this.prisma.items.findMany({
      where: { store_id: store.id, ...(name ? { name: { contains: name, mode: 'insensitive' } } : {}) },
      orderBy: { id: 'desc' },
      take: 50,
    });
    return { total_size: items.length, items };
  }

  @Get('item/reviews')
  async itemReviews(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return [];
    const items = await this.prisma.items.findMany({ where: { store_id: store.id }, select: { id: true } });
    const ids = items.map((i) => i.id);
    if (!ids.length) return [];
    return this.prisma.reviews.findMany({ where: { item_id: { in: ids } }, orderBy: { id: 'desc' }, take: 100 });
  }

  @Put('item/reply-update')
  async itemReplyUpdate(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { id: number; reply: string }) {
    await this.helper.resolveVendor(auth, qToken);
    if (!body?.id) throw new BadRequestException({ errors: [{ code: 'id', message: 'Review id is required' }] });
    await this.prisma.reviews.update({
      where: { id: BigInt(body.id) },
      data: { reply: String(body.reply || ''), updated_at: new Date() },
    });
    return { message: 'Reply updated successfully' };
  }

  @Get('item/recommended')
  async itemRecommended(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') id?: string, @Query('status') status?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    await this.prisma.items.updateMany({
      where: { id: BigInt(id), store_id: store.id },
      data: { recommended: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Item recommended status updated' };
  }

  @Get('item/organic')
  async itemOrganic(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('id') id?: string, @Query('status') status?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store || !id) throw new BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
    await this.prisma.items.updateMany({
      where: { id: BigInt(id), store_id: store.id },
      data: { organic: Number(status) ? 1 : 0, updated_at: new Date() },
    });
    return { message: 'Item organic status updated' };
  }

  @Get('item/pending/item/list')
  async pendingItemList(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return { total_size: 0, items: [] };
    const items = await this.prisma.temp_products.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
    return { total_size: items.length, items };
  }

  @Get('item/requested/item/view/:id')
  async requestedItemView(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Param('id') id?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    return this.prisma.temp_products.findFirst({ where: { id: BigInt(id || 0), store_id: store.id } });
  }

  @Put('item/stock-update')
  async stockUpdate(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: { product_id?: number; id?: number; current_stock?: number; stock?: number }) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    const itemId = body?.product_id || body?.id;
    if (!store || !itemId) throw new BadRequestException({ errors: [{ code: 'product_id', message: 'product_id is required' }] });
    await this.prisma.items.updateMany({
      where: { id: BigInt(itemId), store_id: store.id },
      data: { stock: Number(body?.current_stock ?? body?.stock ?? 0), updated_at: new Date() },
    });
    return { message: 'Stock updated successfully' };
  }

  @Get('item/stock-limit-list')
  async stockLimitList(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('limit') limit = '25', @Query('offset') offset = '1') {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return { total_size: 0, limit: Number(limit), offset: Number(offset), items: [] };
    const take = Math.max(1, Number(limit) || 25);
    const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
    const where = { store_id: store.id, stock: { lte: 10 } };
    const [total, items] = await Promise.all([
      this.prisma.items.count({ where }),
      this.prisma.items.findMany({ where, orderBy: { stock: 'asc' }, take, skip }),
    ]);
    return { total_size: total, limit: take, offset: Number(offset) || 1, items };
  }

  // ==================== 7. POS ====================
  @Get('pos/orders')
  async posOrders(@Headers('authorization') auth?: string, @Query('token') qToken?: string) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) return [];
    return this.prisma.orders.findMany({
      where: { store_id: store.id, order_type: 'pos' },
      orderBy: { id: 'desc' },
      take: 100,
    });
  }

  @Post('pos/place-order')
  async posPlaceOrder(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Body() body?: any) {
    const { store } = await this.helper.resolveVendor(auth, qToken);
    if (!store) throw new NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
    const now = new Date();
    const order = await this.prisma.orders.create({
      data: {
        user_id: body?.user_id ? BigInt(body.user_id) : null,
        store_id: store.id,
        zone_id: store.zone_id,
        module_id: store.module_id,
        order_amount: Number(body?.order_amount || 0),
        payment_status: 'paid',
        order_status: 'delivered',
        payment_method: String(body?.payment_method || 'cash'),
        order_type: 'pos',
        delivered: now,
        created_at: now,
        updated_at: now,
      },
    });
    return { message: 'POS order placed successfully', order_id: Number(order.id) };
  }

  @Get('pos/customers')
  async posCustomers(@Headers('authorization') auth?: string, @Query('token') qToken?: string, @Query('search') search = '') {
    await this.helper.resolveVendor(auth, qToken);
    const q = search.trim();
    return this.prisma.users.findMany({
      where: q ? { OR: [{ f_name: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }] } : {},
      select: { id: true, f_name: true, l_name: true, phone: true, email: true },
      orderBy: { id: 'desc' },
      take: 50,
    });
  }
}
