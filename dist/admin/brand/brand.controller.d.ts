import type { Request } from 'express';
import { BrandService } from './brand.service';
import { AddBrandDto } from './dto/add-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
export declare class BrandController {
    private readonly brandService;
    constructor(brandService: BrandService);
    add(dto: AddBrandDto, file: Express.Multer.File | undefined, req: Request): Promise<{
        message: string;
        data: {
            image_full_url: string;
            translations: any[];
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            slug: string | null;
        };
    }>;
    update(id: number, dto: UpdateBrandDto, file: Express.Multer.File | undefined, req: Request): Promise<{
        message: string;
        data: {
            image_full_url: string;
            translations: any[];
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            slug: string | null;
        };
    }>;
    delete(id: number): Promise<{
        message: string;
    }>;
}
