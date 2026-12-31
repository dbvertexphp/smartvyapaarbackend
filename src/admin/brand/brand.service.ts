import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { compressImage } from '../../common/image/compress-image';
import { AddBrandDto } from './dto/add-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';

const BRAND_MODEL_PATH = 'App\\Models\\Brand';
const DEFAULT_LOCALE = 'en';

@Injectable()
export class BrandService {
  constructor(private readonly prisma: PrismaService) {}

  private validationError(field: string, message: string) {
    return new UnprocessableEntityException({
      message,
      errors: { [field]: [message] },
    });
  }

  private makeSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private async generateSlug(
    tx: Prisma.TransactionClient,
    name: string,
  ): Promise<string> {
    const slug = this.makeSlug(name);
    const last = await tx.brands.findFirst({
      where: { slug: { startsWith: slug } },
      orderBy: { id: 'desc' },
      select: { slug: true },
    });
    if (last?.slug) {
      if (last.slug === slug) return `${slug}-2`;
      const parts = last.slug.split('-');
      const count = parts.pop();
      if (count && /^\d+$/.test(count)) {
        parts.push(String(Number(count) + 1));
        return parts.join('-');
      }
    }
    return slug;
  }

  async add(dto: AddBrandDto, file?: Express.Multer.File) {
    const idx = dto.lang.indexOf('default');
    const name = idx >= 0 ? dto.name[idx]?.trim() : '';

    if (!name) throw this.validationError('name.0', 'Default data is required');
    if (!file) throw this.validationError('image', 'The image field is required.');

    const exists = await this.prisma.brands.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (exists) throw this.validationError('name', 'The name has already been taken.');

    const compressed = await compressImage(file.buffer);
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e6)}.webp`;
    const folder = join(process.cwd(), 'uploads', 'brand');
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, fileName), compressed);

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

        let savedTranslations: any[] = [];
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
    } catch (error) {
      await unlink(join(folder, fileName)).catch(() => undefined);
      throw error;
    }
  }

  async update(id: number, dto: UpdateBrandDto, file?: Express.Multer.File) {
    const brandId = BigInt(id);
    const brand = await this.prisma.brands.findUnique({ where: { id: brandId } });
    if (!brand) throw this.validationError('id', 'Brand not found');

    const idx = dto.lang.indexOf('default');
    const name = idx >= 0 ? dto.name[idx]?.trim() : '';
    if (!name) throw this.validationError('name.0', 'Default data is required');

    const exists = await this.prisma.brands.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, id: { not: brandId } },
    });
    if (exists) throw this.validationError('name', 'The name has already been taken.');

    let imageName = brand.image;
    let oldImagePath: string | null = null;
    const folder = join(process.cwd(), 'uploads', 'brand');

    if (file) {
      const compressed = await compressImage(file.buffer);
      imageName = `${Date.now()}-${Math.round(Math.random() * 1e6)}.webp`;
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, imageName), compressed);
      if (brand.image) oldImagePath = join(folder, brand.image);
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

        let savedTranslations: any[] = [];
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
    } catch (error) {
      if (file && imageName && imageName !== brand.image) {
        await unlink(join(folder, imageName)).catch(() => undefined);
      }
      throw error;
    } finally {
      if (oldImagePath) {
        await unlink(oldImagePath).catch(() => undefined);
      }
    }
  }

  async delete(id: number) {
    const brandId = BigInt(id);
    const brand = await this.prisma.brands.findUnique({ where: { id: brandId } });
    if (!brand) throw this.validationError('id', 'Brand not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.translations.deleteMany({
        where: { translationable_type: BRAND_MODEL_PATH, translationable_id: brandId },
      });
      await tx.brands.delete({ where: { id: brandId } });
    });

    return true;
  }
}
