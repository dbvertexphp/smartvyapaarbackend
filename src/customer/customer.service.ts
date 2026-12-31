import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import {
  apiError,
  extractPolygonFromGeoJson,
  fullUrl,
  parseJson,
  pointInPolygon,
} from '../api/v1/common/api-v1.helpers';
import { compressImage } from '../common/image/compress-image';
import { PrismaService } from '../prisma/prisma.service';
import { AddCustomerAddressDto } from './dto/add-customer-address.dto';
import { UpdateCustomerAddressDto } from './dto/update-customer-address.dto';
import { UpdateCustomerProfileDto } from './dto/update-customer-profile.dto';

@Injectable()
export class CustomerService {
  private readonly logger = new Logger(CustomerService.name);

  constructor(private readonly prisma: PrismaService) {}

  private async findMatchingZoneIds(lat: number, lng: number): Promise<number[]> {
    if (isNaN(lat) || isNaN(lng)) return [];
    const rows: Array<{ id: bigint; geojson: string | null }> = await this.prisma.$queryRaw`
      SELECT id, CASE WHEN coordinates IS NOT NULL THEN ST_AsGeoJSON(coordinates) ELSE NULL END AS geojson
      FROM zones WHERE status = 1
    `;
    const matched: number[] = [];
    for (const r of rows) {
      const poly = extractPolygonFromGeoJson(r.geojson);
      if (pointInPolygon(lat, lng, poly)) matched.push(Number(r.id));
    }
    return matched;
  }

  /** Exact Laravel CustomerController@info response (root user object + userinfo + discount fields) */
  async getInfo(userId: string, lang?: string) {
    const id = BigInt(userId);
    const user = await this.prisma.users.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found.');

    if (lang) {
      await this.prisma.users.update({
        where: { id },
        data: { current_language_key: lang },
      });
    }

    const [userinfo, orderCount, discSettings] = await Promise.all([
      this.prisma.user_infos.findFirst({ where: { user_id: id } }),
      this.prisma.orders.count({ where: { user_id: id } }),
      this.prisma.business_settings.findMany({
        where: {
          key: {
            in: [
              'new_customer_discount_status',
              'new_customer_discount_amount',
              'new_customer_discount_amount_type',
              'new_customer_discount_amount_validity',
              'new_customer_discount_validity_type',
            ],
          },
        },
      }),
    ]);

    const ds = Object.fromEntries(discSettings.map((s) => [s.key, s.value]));
    const createdAt = user.created_at ? new Date(user.created_at) : new Date();
    const memberSinceDays = Math.max(0, Math.floor((Date.now() - createdAt.getTime()) / (24 * 60 * 60 * 1000)));
    const isValidDiscount = ds['new_customer_discount_status'] === '1' && orderCount === 0;

    const { password, ...safeUser } = user as any;
    return {
      ...safeUser,
      id: Number(user.id),
      wallet_balance: Number(user.wallet_balance || 0),
      loyalty_point: Number(user.loyalty_point || 0),
      image_full_url: fullUrl('profile', user.image),
      userinfo: userinfo ? { ...userinfo, image_full_url: fullUrl('profile', userinfo.image) } : null,
      order_count: orderCount,
      member_since_days: memberSinceDays,
      selected_modules_for_interest: parseJson(user.module_ids, []),
      is_valid_for_discount: isValidDiscount,
      discount_amount: Number(ds['new_customer_discount_amount'] || 0),
      discount_amount_type: ds['new_customer_discount_amount_type'] || 'amount',
      validity: String(ds['new_customer_discount_amount_validity'] || ''),
    };
  }

  /** Exact Laravel CustomerController@update_profile */
  async updateProfile(
    userId: string,
    dto: UpdateCustomerProfileDto & { phone?: string; password?: string },
    image?: Express.Multer.File,
  ) {
    const id = BigInt(userId);
    const user = await this.prisma.users.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found.');

    const folder = join(process.cwd(), 'uploads', 'profile');
    let newImage: string | undefined;

    if (image) {
      const compressed = await compressImage(image.buffer);
      newImage = `${randomUUID()}.webp`;
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, newImage), compressed);
    }

    const nameParts = dto.name ? dto.name.trim().split(/\s+/) : [];
    const fName = dto.name !== undefined ? nameParts[0] || '' : user.f_name;
    const lName = dto.name !== undefined ? nameParts.slice(1).join(' ') : user.l_name;

    const data: Prisma.usersUpdateInput = {
      ...(dto.name !== undefined ? { f_name: fName, l_name: lName } : {}),
      ...(dto.email !== undefined ? { email: dto.email } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.password && dto.password.length >= 6 ? { password: await bcrypt.hash(dto.password, 10) } : {}),
      ...(newImage ? { image: newImage } : {}),
      updated_at: new Date(),
    };

    try {
      await this.prisma.users.update({ where: { id }, data });
      await this.prisma.user_infos.updateMany({
        where: { user_id: id },
        data: {
          ...(dto.name !== undefined ? { f_name: fName || '', l_name: lName || '' } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          ...(newImage ? { image: newImage } : {}),
          updated_at: new Date(),
        },
      });
      if (newImage && user.image) {
        await this.removeImage(join(folder, user.image));
      }

      return { message: 'Profile successfully updated' };
    } catch (error) {
      if (newImage) await this.removeImage(join(folder, newImage));
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('The email or phone has already been taken.');
      }
      throw error;
    }
  }

  /** Exact Laravel CustomerController@remove_account */
  async removeAccount(userId: string) {
    const id = BigInt(userId);
    const user = await this.prisma.users.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found.');

    const ongoing = await this.prisma.orders.count({
      where: {
        user_id: id,
        is_guest: 0,
        order_status: { in: ['pending', 'accepted', 'confirmed', 'processing', 'handover', 'picked_up'] },
      },
    });
    if (ongoing > 0) {
      throw new HttpException(
        apiError('on-going', 'Please complete your ongoing and accepted orders'),
        203,
      );
    }

    await this.prisma.user_infos.deleteMany({ where: { user_id: id } });
    await this.prisma.users.delete({ where: { id } });
    return [];
  }

  /** Exact Laravel CustomerController@add_new_address */
  async addAddress(userId: string, dto: AddCustomerAddressDto) {
    const uid = BigInt(userId);
    const user = await this.prisma.users.findUnique({ where: { id: uid }, select: { id: true } });
    if (!user) throw new NotFoundException('User not found.');

    let zoneIds = await this.findMatchingZoneIds(Number(dto.latitude), Number(dto.longitude));
    if (!zoneIds.length && dto.zone_id) {
      zoneIds = [Number(dto.zone_id)];
    }
    if (!zoneIds.length) {
      throw new HttpException(apiError('coordinates', 'Service not available in this area'), 403);
    }

    const now = new Date();
    await this.prisma.customer_addresses.create({
      data: {
        user_id: uid,
        address_type: dto.address_type,
        contact_person_number: dto.contact_person_number,
        address: dto.address,
        latitude: dto.latitude,
        longitude: dto.longitude,
        zone_id: BigInt(zoneIds[0]),
        contact_person_name: dto.contact_person_name ?? '',
        road: dto.road ?? '',
        house: dto.house ?? '',
        floor: dto.floor ?? '',
        pincode: Number(dto.pincode) || 0,
        created_at: now,
        updated_at: now,
      },
    });

    return { message: 'Successfully added', zone_ids: zoneIds };
  }

  /** Exact Laravel CustomerController@address_list */
  async getAddressList(userId: string, limit = '10', offset = '1') {
    const take = Math.min(100, Math.max(1, Number(limit) || 10));
    const page = Math.max(1, Number(offset) || 1);
    const where = { user_id: BigInt(userId) };
    const [total_size, addresses] = await Promise.all([
      this.prisma.customer_addresses.count({ where }),
      this.prisma.customer_addresses.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * take,
        take,
      }),
    ]);
    return {
      total_size,
      limit: Number(limit) || 10,
      offset: Number(offset) || 1,
      addresses,
    };
  }

  /** Exact Laravel CustomerController@update_address */
  async updateAddress(userId: string, addressId: number, dto: UpdateCustomerAddressDto) {
    let zoneIdVal = dto.zone_id ? Number(dto.zone_id) : undefined;
    if (dto.latitude && dto.longitude) {
      const matched = await this.findMatchingZoneIds(Number(dto.latitude), Number(dto.longitude));
      if (matched.length) zoneIdVal = matched[0];
    }

    const data: Prisma.customer_addressesUpdateManyMutationInput = {
      ...(dto.address_type !== undefined ? { address_type: dto.address_type } : {}),
      ...(dto.contact_person_number !== undefined ? { contact_person_number: dto.contact_person_number } : {}),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
      ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
      ...(zoneIdVal !== undefined ? { zone_id: BigInt(zoneIdVal) } : {}),
      ...(dto.contact_person_name !== undefined ? { contact_person_name: dto.contact_person_name } : {}),
      ...(dto.road !== undefined ? { road: dto.road } : {}),
      ...(dto.house !== undefined ? { house: dto.house } : {}),
      ...(dto.floor !== undefined ? { floor: dto.floor } : {}),
      ...(dto.pincode !== undefined ? { pincode: Number(dto.pincode) || 0 } : {}),
      updated_at: new Date(),
    };

    const result = await this.prisma.customer_addresses.updateMany({
      where: { id: BigInt(addressId), user_id: BigInt(userId) },
      data,
    });
    if (result.count === 0) throw new NotFoundException('Not found');

    return { message: 'Updated successfully', zone_id: zoneIdVal ?? null };
  }

  /** Exact Laravel CustomerController@delete_address */
  async deleteAddress(userId: string, addressId: number) {
    const result = await this.prisma.customer_addresses.deleteMany({
      where: { id: BigInt(addressId), user_id: BigInt(userId) },
    });
    if (result.count === 0) throw new NotFoundException('Not found');
    return { message: 'Successfully removed' };
  }

  private async removeImage(path: string): Promise<void> {
    try {
      await unlink(path);
    } catch {
      this.logger.warn(`Could not remove customer profile image: ${path}`);
    }
  }
}
