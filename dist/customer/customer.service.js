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
var CustomerService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomerService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const bcrypt = __importStar(require("bcryptjs"));
const crypto_1 = require("crypto");
const promises_1 = require("fs/promises");
const path_1 = require("path");
const api_v1_helpers_1 = require("../api/v1/common/api-v1.helpers");
const compress_image_1 = require("../common/image/compress-image");
const prisma_service_1 = require("../prisma/prisma.service");
let CustomerService = CustomerService_1 = class CustomerService {
    prisma;
    logger = new common_1.Logger(CustomerService_1.name);
    constructor(prisma) {
        this.prisma = prisma;
    }
    async findMatchingZoneIds(lat, lng) {
        if (isNaN(lat) || isNaN(lng))
            return [];
        const rows = await this.prisma.$queryRaw `
      SELECT id, CASE WHEN coordinates IS NOT NULL THEN ST_AsGeoJSON(coordinates) ELSE NULL END AS geojson
      FROM zones WHERE status = 1
    `;
        const matched = [];
        for (const r of rows) {
            const poly = (0, api_v1_helpers_1.extractPolygonFromGeoJson)(r.geojson);
            if ((0, api_v1_helpers_1.pointInPolygon)(lat, lng, poly))
                matched.push(Number(r.id));
        }
        return matched;
    }
    async getInfo(userId, lang) {
        const id = BigInt(userId);
        const user = await this.prisma.users.findUnique({ where: { id } });
        if (!user)
            throw new common_1.NotFoundException('User not found.');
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
        const { password, ...safeUser } = user;
        return {
            ...safeUser,
            id: Number(user.id),
            wallet_balance: Number(user.wallet_balance || 0),
            loyalty_point: Number(user.loyalty_point || 0),
            image_full_url: (0, api_v1_helpers_1.fullUrl)('profile', user.image),
            userinfo: userinfo ? { ...userinfo, image_full_url: (0, api_v1_helpers_1.fullUrl)('profile', userinfo.image) } : null,
            order_count: orderCount,
            member_since_days: memberSinceDays,
            selected_modules_for_interest: (0, api_v1_helpers_1.parseJson)(user.module_ids, []),
            is_valid_for_discount: isValidDiscount,
            discount_amount: Number(ds['new_customer_discount_amount'] || 0),
            discount_amount_type: ds['new_customer_discount_amount_type'] || 'amount',
            validity: String(ds['new_customer_discount_amount_validity'] || ''),
        };
    }
    async updateProfile(userId, dto, image) {
        const id = BigInt(userId);
        const user = await this.prisma.users.findUnique({ where: { id } });
        if (!user)
            throw new common_1.NotFoundException('User not found.');
        const folder = (0, path_1.join)(process.cwd(), 'uploads', 'profile');
        let newImage;
        if (image) {
            const compressed = await (0, compress_image_1.compressImage)(image.buffer);
            newImage = `${(0, crypto_1.randomUUID)()}.webp`;
            await (0, promises_1.mkdir)(folder, { recursive: true });
            await (0, promises_1.writeFile)((0, path_1.join)(folder, newImage), compressed);
        }
        const nameParts = dto.name ? dto.name.trim().split(/\s+/) : [];
        const fName = dto.name !== undefined ? nameParts[0] || '' : user.f_name;
        const lName = dto.name !== undefined ? nameParts.slice(1).join(' ') : user.l_name;
        const data = {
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
                await this.removeImage((0, path_1.join)(folder, user.image));
            }
            return { message: 'Profile successfully updated' };
        }
        catch (error) {
            if (newImage)
                await this.removeImage((0, path_1.join)(folder, newImage));
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new common_1.ConflictException('The email or phone has already been taken.');
            }
            throw error;
        }
    }
    async removeAccount(userId) {
        const id = BigInt(userId);
        const user = await this.prisma.users.findUnique({ where: { id } });
        if (!user)
            throw new common_1.NotFoundException('User not found.');
        const ongoing = await this.prisma.orders.count({
            where: {
                user_id: id,
                is_guest: 0,
                order_status: { in: ['pending', 'accepted', 'confirmed', 'processing', 'handover', 'picked_up'] },
            },
        });
        if (ongoing > 0) {
            throw new common_1.HttpException((0, api_v1_helpers_1.apiError)('on-going', 'Please complete your ongoing and accepted orders'), 203);
        }
        await this.prisma.user_infos.deleteMany({ where: { user_id: id } });
        await this.prisma.users.delete({ where: { id } });
        return [];
    }
    async addAddress(userId, dto) {
        const uid = BigInt(userId);
        const user = await this.prisma.users.findUnique({ where: { id: uid }, select: { id: true } });
        if (!user)
            throw new common_1.NotFoundException('User not found.');
        let zoneIds = await this.findMatchingZoneIds(Number(dto.latitude), Number(dto.longitude));
        if (!zoneIds.length && dto.zone_id) {
            zoneIds = [Number(dto.zone_id)];
        }
        if (!zoneIds.length) {
            throw new common_1.HttpException((0, api_v1_helpers_1.apiError)('coordinates', 'Service not available in this area'), 403);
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
    async getAddressList(userId, limit = '10', offset = '1') {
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
    async updateAddress(userId, addressId, dto) {
        let zoneIdVal = dto.zone_id ? Number(dto.zone_id) : undefined;
        if (dto.latitude && dto.longitude) {
            const matched = await this.findMatchingZoneIds(Number(dto.latitude), Number(dto.longitude));
            if (matched.length)
                zoneIdVal = matched[0];
        }
        const data = {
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
        if (result.count === 0)
            throw new common_1.NotFoundException('Not found');
        return { message: 'Updated successfully', zone_id: zoneIdVal ?? null };
    }
    async deleteAddress(userId, addressId) {
        const result = await this.prisma.customer_addresses.deleteMany({
            where: { id: BigInt(addressId), user_id: BigInt(userId) },
        });
        if (result.count === 0)
            throw new common_1.NotFoundException('Not found');
        return { message: 'Successfully removed' };
    }
    async removeImage(path) {
        try {
            await (0, promises_1.unlink)(path);
        }
        catch {
            this.logger.warn(`Could not remove customer profile image: ${path}`);
        }
    }
};
exports.CustomerService = CustomerService;
exports.CustomerService = CustomerService = CustomerService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CustomerService);
//# sourceMappingURL=customer.service.js.map