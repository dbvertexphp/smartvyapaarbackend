import { PrismaService } from '../../prisma/prisma.service';
import { AddBrandDto } from './dto/add-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
export declare class BrandService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private validationError;
    private makeSlug;
    private generateSlug;
    add(dto: AddBrandDto, file?: Express.Multer.File): Promise<{
        translations: any[];
        id: bigint;
        image: string | null;
        created_at: Date | null;
        updated_at: Date | null;
        name: string;
        status: number;
        slug: string | null;
    }>;
    update(id: number, dto: UpdateBrandDto, file?: Express.Multer.File): Promise<{
        translations: any[];
        id: bigint;
        image: string | null;
        created_at: Date | null;
        updated_at: Date | null;
        name: string;
        status: number;
        slug: string | null;
    }>;
    delete(id: number): Promise<boolean>;
}
