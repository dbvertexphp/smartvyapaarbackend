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
exports.BrandService = void 0;
const common_1 = require("@nestjs/common");
const promises_1 = require("fs/promises");
const path_1 = require("path");
const prisma_service_1 = require("../../prisma/prisma.service");
const compress_image_1 = require("../../common/image/compress-image");
const BRAND_MODEL_PATH = 'App\\Models\\Brand';
const DEFAULT_LOCALE = 'en';
let BrandService = class BrandService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    validationError(field, message) {
        return new common_1.UnprocessableEntityException({
            message,
            errors: { [field]: [message] },
        });
    }
    makeSlug(name) {
        return name
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }
    async generateSlug(tx, name) {
        const slug = this.makeSlug(name);
        const last = await tx.brands.findFirst({
            where: { slug: { startsWith: slug } },
            orderBy: { id: 'desc' },
            select: { slug: true },
        });
        if (last?.slug) {
            if (last.slug === slug)
                return `${slug}-2`;
            const parts = last.slug.split('-');
            const count = parts.pop();
            if (count && /^\d+$/.test(count)) {
                parts.push(String(Number(count) + 1));
                return parts.join('-');
            }
        }
        return slug;
    }
    async add(dto, file) {
        const idx = dto.lang.indexOf('default');
        const name = idx >= 0 ? dto.name[idx]?.trim() : '';
        if (!name)
            throw this.validationError('name.0', 'Default data is required');
        if (!file)
            throw this.validationError('image', 'The image field is required.');
        const exists = await this.prisma.brands.findFirst({
            where: { name: { equals: name, mode: 'insensitive' } },
        });
        if (exists)
            throw this.validationError('name', 'The name has already been taken.');
        const compressed = await (0, compress_image_1.compressImage)(file.buffer);
        const fileName = `${Date.now()}-${Math.round(Math.random() * 1e6)}.webp`;
        const folder = (0, path_1.join)(process.cwd(), 'uploads', 'brand');
        await (0, promises_1.mkdir)(folder, { recursive: true });
        await (0, promises_1.writeFile)((0, path_1.join)(folder, fileName), compressed);
        const translations = dto.lang
            .map((locale, i) => {
            const typed = (dto.name[i] ?? '').trim();
            const value = locale === DEFAULT_LOCALE && !typed ? name : typed;
            return { locale, value };
        })
            .filter((t) => t.locale !== 'default' && t.value);
        try {
            return await this.prisma.$transaction(async (tx) => {
                const now = new Date();
                const created = await tx.brands.create({
                    data: { name, image: fileName, created_at: now, updated_at: now },
                });
                const brand = await tx.brands.update({
                    where: { id: created.id },
                    data: { slug: await this.generateSlug(tx, name) },
                });
                let savedTranslations = [];
                if (translations.length) {
                    await tx.translations.createMany({
                        data: translations.map((t) => ({
                            translationable_type: BRAND_MODEL_PATH,
                            translationable_id: brand.id,
                            locale: t.locale,
                            key: 'name',
                            value: t.value,
                        })),
                    });
                    savedTranslations = await tx.translations.findMany({
                        where: { translationable_type: BRAND_MODEL_PATH, translationable_id: brand.id },
                    });
                }
                return { ...brand, translations: savedTranslations };
            });
        }
        catch (error) {
            await (0, promises_1.unlink)((0, path_1.join)(folder, fileName)).catch(() => undefined);
            throw error;
        }
    }
    async update(id, dto, file) {
        const brandId = BigInt(id);
        const brand = await this.prisma.brands.findUnique({ where: { id: brandId } });
        if (!brand)
            throw this.validationError('id', 'Brand not found');
        const idx = dto.lang.indexOf('default');
        const name = idx >= 0 ? dto.name[idx]?.trim() : '';
        if (!name)
            throw this.validationError('name.0', 'Default data is required');
        const exists = await this.prisma.brands.findFirst({
            where: { name: { equals: name, mode: 'insensitive' }, id: { not: brandId } },
        });
        if (exists)
            throw this.validationError('name', 'The name has already been taken.');
        let imageName = brand.image;
        let oldImagePath = null;
        const folder = (0, path_1.join)(process.cwd(), 'uploads', 'brand');
        if (file) {
            const compressed = await (0, compress_image_1.compressImage)(file.buffer);
            imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}.webp`;
            await (0, promises_1.mkdir)(folder, { recursive: true });
            await (0, promises_1.writeFile)((0, path_1.join)(folder, imageName), compressed);
            if (brand.image)
                oldImagePath = (0, path_1.join)(folder, brand.image);
        }
        const translations = dto.lang
            .map((locale, i) => {
            const typed = (dto.name[i] ?? '').trim();
            const value = locale === DEFAULT_LOCALE && !typed ? name : typed;
            return { locale, value };
        })
            .filter((t) => t.locale !== 'default' && t.value);
        try {
            return await this.prisma.$transaction(async (tx) => {
                let slug = brand.slug;
                if (!slug) {
                    slug = `${this.makeSlug(name)}${brand.id}`;
                }
                const updated = await tx.brands.update({
                    where: { id: brandId },
                    data: { name, slug, image: imageName, updated_at: new Date() },
                });
                await tx.translations.deleteMany({
                    where: { translationable_type: BRAND_MODEL_PATH, translationable_id: brandId, key: 'name' },
                });
                let savedTranslations = [];
                if (translations.length) {
                    await tx.translations.createMany({
                        data: translations.map((t) => ({
                            translationable_type: BRAND_MODEL_PATH,
                            translationable_id: brandId,
                            locale: t.locale,
                            key: 'name',
                            value: t.value,
                        })),
                    });
                    savedTranslations = await tx.translations.findMany({
                        where: { translationable_type: BRAND_MODEL_PATH, translationable_id: brandId },
                    });
                }
                return { ...updated, translations: savedTranslations };
            });
        }
        catch (error) {
            if (file && imageName && imageName !== brand.image) {
                await (0, promises_1.unlink)((0, path_1.join)(folder, imageName)).catch(() => undefined);
            }
            throw error;
        }
        finally {
            if (oldImagePath) {
                await (0, promises_1.unlink)(oldImagePath).catch(() => undefined);
            }
        }
    }
    async delete(id) {
        const brandId = BigInt(id);
        const brand = await this.prisma.brands.findUnique({ where: { id: brandId } });
        if (!brand)
            throw this.validationError('id', 'Brand not found');
        await this.prisma.$transaction(async (tx) => {
            await tx.translations.deleteMany({
                where: { translationable_type: BRAND_MODEL_PATH, translationable_id: brandId },
            });
            await tx.brands.delete({ where: { id: brandId } });
        });
        return true;
    }
};
exports.BrandService = BrandService;
exports.BrandService = BrandService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], BrandService);
//# sourceMappingURL=brand.service.js.map