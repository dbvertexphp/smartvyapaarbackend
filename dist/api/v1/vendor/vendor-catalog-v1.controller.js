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
exports.VendorCatalogV1Controller = void 0;
const common_1 = require("@nestjs/common");
const bcrypt = __importStar(require("bcryptjs"));
const prisma_service_1 = require("../../../prisma/prisma.service");
const vendor_v1_helper_1 = require("./vendor-v1.helper");
let VendorCatalogV1Controller = class VendorCatalogV1Controller {
    prisma;
    helper;
    constructor(prisma, helper) {
        this.prisma = prisma;
        this.helper = helper;
    }
    async couponList(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        return this.prisma.coupons.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
    }
    async couponView(auth, qToken, couponId) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !couponId)
            throw new common_1.BadRequestException({ errors: [{ code: 'coupon_id', message: 'coupon_id is required' }] });
        return this.prisma.coupons.findFirst({ where: { id: BigInt(couponId), store_id: store.id } });
    }
    async couponViewRaw(auth, qToken, couponId) {
        return this.couponView(auth, qToken, couponId);
    }
    async couponStore(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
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
    async couponUpdate(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.coupon_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'coupon_id', message: 'coupon_id is required' }] });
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
    async couponStatus(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.coupon_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'coupon_id', message: 'coupon_id is required' }] });
        await this.prisma.coupons.updateMany({
            where: { id: BigInt(body.coupon_id), store_id: store.id },
            data: { status: Number(body.status) ? 1 : 0, updated_at: new Date() },
        });
        return { message: 'Coupon status updated' };
    }
    async couponDelete(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.coupon_id)
            throw new common_1.BadRequestException({ errors: [{ code: 'coupon_id', message: 'coupon_id is required' }] });
        await this.prisma.coupons.deleteMany({ where: { id: BigInt(body.coupon_id), store_id: store.id } });
        return { message: 'Coupon deleted successfully' };
    }
    async couponSearch(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        const q = String(body?.search || '').trim();
        return this.prisma.coupons.findMany({
            where: {
                store_id: store.id,
                ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] } : {}),
            },
            orderBy: { id: 'desc' },
        });
    }
    async adList(auth, qToken, limit = '25', offset = '1') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, limit: Number(limit), offset: Number(offset), advertisements: [] };
        const take = Math.max(1, Number(limit) || 25);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const [total, advertisements] = await Promise.all([
            this.prisma.advertisements.count({ where: { store_id: store.id } }),
            this.prisma.advertisements.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, advertisements };
    }
    async adShow(auth, qToken, id) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        const ad = await this.prisma.advertisements.findFirst({ where: { id: BigInt(id || 0), store_id: store.id } });
        if (!ad)
            throw new common_1.NotFoundException({ errors: [{ code: 'ad', message: 'Advertisement not found' }] });
        return ad;
    }
    async adStore(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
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
    async adUpdate(auth, qToken, id, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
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
    async adStatus(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.advertisements.updateMany({
            where: { id: BigInt(body?.id || 0), store_id: store.id },
            data: { status: body?.status || 'paused', pause_note: body?.pause_note || null, updated_at: new Date() },
        });
        return { message: 'Advertisement status updated' };
    }
    async adDestroy(auth, qToken, id) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.advertisements.deleteMany({ where: { id: BigInt(id || 0), store_id: store.id } });
        return { message: 'Advertisement deleted successfully' };
    }
    async adCopy(auth, qToken, body) {
        return this.adStore(auth, qToken, body);
    }
    async addonList(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        return this.prisma.add_ons.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
    }
    async addonStore(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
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
    async addonUpdate(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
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
    async addonStatus(auth, qToken, id, status) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
        await this.prisma.add_ons.updateMany({
            where: { id: BigInt(id), store_id: store.id },
            data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
        });
        return { message: 'Addon status updated' };
    }
    async addonDelete(auth, qToken, qId, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.add_ons.deleteMany({ where: { id: BigInt(qId || body?.id || 0), store_id: store.id } });
        return { message: 'Addon deleted successfully' };
    }
    async bannerList(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        return this.prisma.banners.findMany({
            where: { type: 'store_wise', data: String(store.id) },
            orderBy: { id: 'desc' },
        });
    }
    async bannerStore(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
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
    async bannerUpdate(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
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
    async bannerStatus(auth, qToken, id, status) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
        await this.prisma.banners.updateMany({
            where: { id: BigInt(id), data: String(store.id) },
            data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
        });
        return { message: 'Banner status updated' };
    }
    async bannerDelete(auth, qToken, qId, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.banners.deleteMany({ where: { id: BigInt(qId || body?.id || 0), data: String(store.id) } });
        return { message: 'Banner deleted successfully' };
    }
    async dmList(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        return this.prisma.delivery_men.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
    }
    async dmStore(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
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
    async dmPreview(auth, qToken, id) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
        return this.prisma.delivery_men.findFirst({ where: { id: BigInt(id), store_id: store.id } });
    }
    async dmStatus(auth, qToken, id, status) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
        await this.prisma.delivery_men.updateMany({
            where: { id: BigInt(id), store_id: store.id },
            data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
        });
        return { message: 'Deliveryman status updated' };
    }
    async dmUpdate(auth, qToken, id, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        const data = { updated_at: new Date() };
        if (body?.f_name)
            data.f_name = String(body.f_name);
        if (body?.l_name !== undefined)
            data.l_name = String(body.l_name);
        if (body?.phone)
            data.phone = String(body.phone);
        if (body?.email)
            data.email = String(body.email);
        if (body?.password)
            data.password = await bcrypt.hash(String(body.password), 10);
        await this.prisma.delivery_men.updateMany({ where: { id: BigInt(id || 0), store_id: store.id }, data });
        return { message: 'Deliveryman updated successfully' };
    }
    async dmDelete(auth, qToken, qId, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.delivery_men.deleteMany({ where: { id: BigInt(qId || body?.id || 0), store_id: store.id } });
        return { message: 'Deliveryman deleted successfully' };
    }
    async dmSearch(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        const q = String(body?.search || '').trim();
        return this.prisma.delivery_men.findMany({
            where: {
                store_id: store.id,
                ...(q ? { OR: [{ f_name: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }] } : {}),
            },
            orderBy: { id: 'desc' },
        });
    }
    async itemStore(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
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
    async itemUpdate(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !body?.id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
        const data = { updated_at: new Date() };
        if (body.name !== undefined)
            data.name = String(body.name);
        if (body.description !== undefined)
            data.description = String(body.description);
        if (body.price !== undefined)
            data.price = Number(body.price);
        if (body.discount !== undefined)
            data.discount = Number(body.discount);
        if (body.stock !== undefined)
            data.stock = Number(body.stock);
        await this.prisma.items.updateMany({ where: { id: BigInt(body.id), store_id: store.id }, data });
        return { message: 'Item updated successfully' };
    }
    async itemDelete(auth, qToken, qId, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        await this.prisma.items.deleteMany({ where: { id: BigInt(qId || body?.id || 0), store_id: store.id } });
        return { message: 'Item deleted successfully' };
    }
    async itemStatus(auth, qToken, id, status) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
        await this.prisma.items.updateMany({
            where: { id: BigInt(id), store_id: store.id },
            data: { status: Number(status) ? 1 : 0, updated_at: new Date() },
        });
        return { message: 'Item status updated' };
    }
    async itemDetails(auth, qToken, id) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        const item = await this.prisma.items.findFirst({ where: { id: BigInt(id || 0), store_id: store.id } });
        if (!item)
            throw new common_1.NotFoundException({ errors: [{ code: 'item', message: 'Item not found' }] });
        return item;
    }
    async itemSearch(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, items: [] };
        const name = String(body?.name || '').trim();
        const items = await this.prisma.items.findMany({
            where: { store_id: store.id, ...(name ? { name: { contains: name, mode: 'insensitive' } } : {}) },
            orderBy: { id: 'desc' },
            take: 50,
        });
        return { total_size: items.length, items };
    }
    async itemReviews(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        const items = await this.prisma.items.findMany({ where: { store_id: store.id }, select: { id: true } });
        const ids = items.map((i) => i.id);
        if (!ids.length)
            return [];
        return this.prisma.reviews.findMany({ where: { item_id: { in: ids } }, orderBy: { id: 'desc' }, take: 100 });
    }
    async itemReplyUpdate(auth, qToken, body) {
        await this.helper.resolveVendor(auth, qToken);
        if (!body?.id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'Review id is required' }] });
        await this.prisma.reviews.update({
            where: { id: BigInt(body.id) },
            data: { reply: String(body.reply || ''), updated_at: new Date() },
        });
        return { message: 'Reply updated successfully' };
    }
    async itemRecommended(auth, qToken, id, status) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
        await this.prisma.items.updateMany({
            where: { id: BigInt(id), store_id: store.id },
            data: { recommended: Number(status) ? 1 : 0, updated_at: new Date() },
        });
        return { message: 'Item recommended status updated' };
    }
    async itemOrganic(auth, qToken, id, status) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store || !id)
            throw new common_1.BadRequestException({ errors: [{ code: 'id', message: 'id is required' }] });
        await this.prisma.items.updateMany({
            where: { id: BigInt(id), store_id: store.id },
            data: { organic: Number(status) ? 1 : 0, updated_at: new Date() },
        });
        return { message: 'Item organic status updated' };
    }
    async pendingItemList(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, items: [] };
        const items = await this.prisma.temp_products.findMany({ where: { store_id: store.id }, orderBy: { id: 'desc' } });
        return { total_size: items.length, items };
    }
    async requestedItemView(auth, qToken, id) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
        return this.prisma.temp_products.findFirst({ where: { id: BigInt(id || 0), store_id: store.id } });
    }
    async stockUpdate(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        const itemId = body?.product_id || body?.id;
        if (!store || !itemId)
            throw new common_1.BadRequestException({ errors: [{ code: 'product_id', message: 'product_id is required' }] });
        await this.prisma.items.updateMany({
            where: { id: BigInt(itemId), store_id: store.id },
            data: { stock: Number(body?.current_stock ?? body?.stock ?? 0), updated_at: new Date() },
        });
        return { message: 'Stock updated successfully' };
    }
    async stockLimitList(auth, qToken, limit = '25', offset = '1') {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return { total_size: 0, limit: Number(limit), offset: Number(offset), items: [] };
        const take = Math.max(1, Number(limit) || 25);
        const skip = (Math.max(1, Number(offset) || 1) - 1) * take;
        const where = { store_id: store.id, stock: { lte: 10 } };
        const [total, items] = await Promise.all([
            this.prisma.items.count({ where }),
            this.prisma.items.findMany({ where, orderBy: { stock: 'asc' }, take, skip }),
        ]);
        return { total_size: total, limit: take, offset: Number(offset) || 1, items };
    }
    async posOrders(auth, qToken) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            return [];
        return this.prisma.orders.findMany({
            where: { store_id: store.id, order_type: 'pos' },
            orderBy: { id: 'desc' },
            take: 100,
        });
    }
    async posPlaceOrder(auth, qToken, body) {
        const { store } = await this.helper.resolveVendor(auth, qToken);
        if (!store)
            throw new common_1.NotFoundException({ errors: [{ code: 'store', message: 'Store not found' }] });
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
    async posCustomers(auth, qToken, search = '') {
        await this.helper.resolveVendor(auth, qToken);
        const q = search.trim();
        return this.prisma.users.findMany({
            where: q ? { OR: [{ f_name: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }] } : {},
            select: { id: true, f_name: true, l_name: true, phone: true, email: true },
            orderBy: { id: 'desc' },
            take: 50,
        });
    }
};
exports.VendorCatalogV1Controller = VendorCatalogV1Controller;
__decorate([
    (0, common_1.Get)('coupon/list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "couponList", null);
__decorate([
    (0, common_1.Get)('coupon/view'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('coupon_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "couponView", null);
__decorate([
    (0, common_1.Get)('coupon/view-without-translate'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('coupon_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "couponViewRaw", null);
__decorate([
    (0, common_1.Post)('coupon/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "couponStore", null);
__decorate([
    (0, common_1.Post)('coupon/update'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "couponUpdate", null);
__decorate([
    (0, common_1.Post)('coupon/status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "couponStatus", null);
__decorate([
    (0, common_1.Post)('coupon/delete'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "couponDelete", null);
__decorate([
    (0, common_1.Post)('coupon/search'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "couponSearch", null);
__decorate([
    (0, common_1.Get)('advertisement'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "adList", null);
__decorate([
    (0, common_1.Get)('advertisement/details/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "adShow", null);
__decorate([
    (0, common_1.Post)('advertisement/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "adStore", null);
__decorate([
    (0, common_1.Post)('advertisement/update/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Param)('id')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "adUpdate", null);
__decorate([
    (0, common_1.Put)('advertisement/status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "adStatus", null);
__decorate([
    (0, common_1.Delete)('advertisement/delete/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "adDestroy", null);
__decorate([
    (0, common_1.Post)('advertisement/copy-add-post'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "adCopy", null);
__decorate([
    (0, common_1.Get)('addon'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "addonList", null);
__decorate([
    (0, common_1.Post)('addon/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "addonStore", null);
__decorate([
    (0, common_1.Put)('addon/update'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "addonUpdate", null);
__decorate([
    (0, common_1.Get)('addon/status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "addonStatus", null);
__decorate([
    (0, common_1.Delete)('addon/delete'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "addonDelete", null);
__decorate([
    (0, common_1.Get)('banner'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "bannerList", null);
__decorate([
    (0, common_1.Post)('banner/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "bannerStore", null);
__decorate([
    (0, common_1.Put)('banner/update'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "bannerUpdate", null);
__decorate([
    (0, common_1.Get)('banner/status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "bannerStatus", null);
__decorate([
    (0, common_1.Delete)('banner/delete'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "bannerDelete", null);
__decorate([
    (0, common_1.Get)('delivery-man/list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "dmList", null);
__decorate([
    (0, common_1.Post)('delivery-man/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "dmStore", null);
__decorate([
    (0, common_1.Get)('delivery-man/preview'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "dmPreview", null);
__decorate([
    (0, common_1.Get)('delivery-man/status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "dmStatus", null);
__decorate([
    (0, common_1.Post)('delivery-man/update/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Param)('id')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "dmUpdate", null);
__decorate([
    (0, common_1.Delete)('delivery-man/delete'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "dmDelete", null);
__decorate([
    (0, common_1.Post)('delivery-man/search'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "dmSearch", null);
__decorate([
    (0, common_1.Post)('item/store'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemStore", null);
__decorate([
    (0, common_1.Put)('item/update'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemUpdate", null);
__decorate([
    (0, common_1.Delete)('item/delete'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemDelete", null);
__decorate([
    (0, common_1.Get)('item/status'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemStatus", null);
__decorate([
    (0, common_1.Get)('item/details/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemDetails", null);
__decorate([
    (0, common_1.Post)('item/search'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemSearch", null);
__decorate([
    (0, common_1.Get)('item/reviews'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemReviews", null);
__decorate([
    (0, common_1.Put)('item/reply-update'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemReplyUpdate", null);
__decorate([
    (0, common_1.Get)('item/recommended'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemRecommended", null);
__decorate([
    (0, common_1.Get)('item/organic'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('id')),
    __param(3, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "itemOrganic", null);
__decorate([
    (0, common_1.Get)('item/pending/item/list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "pendingItemList", null);
__decorate([
    (0, common_1.Get)('item/requested/item/view/:id'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "requestedItemView", null);
__decorate([
    (0, common_1.Put)('item/stock-update'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "stockUpdate", null);
__decorate([
    (0, common_1.Get)('item/stock-limit-list'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "stockLimitList", null);
__decorate([
    (0, common_1.Get)('pos/orders'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "posOrders", null);
__decorate([
    (0, common_1.Post)('pos/place-order'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "posPlaceOrder", null);
__decorate([
    (0, common_1.Get)('pos/customers'),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Query)('token')),
    __param(2, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], VendorCatalogV1Controller.prototype, "posCustomers", null);
exports.VendorCatalogV1Controller = VendorCatalogV1Controller = __decorate([
    (0, common_1.Controller)('v1/vendor'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        vendor_v1_helper_1.VendorV1Helper])
], VendorCatalogV1Controller);
//# sourceMappingURL=vendor-catalog-v1.controller.js.map