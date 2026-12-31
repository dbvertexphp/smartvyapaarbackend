import type { Response } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
export declare class ItemV1Controller {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private getZoneStoreIds;
    private enrichItems;
    private buildBaseWhere;
    getGenericNameList(): Promise<string[]>;
    getAllergyNameList(): Promise<string[]>;
    getNutritionNameList(): Promise<string[]>;
    testJson(): {
        message: string;
    };
    getLatest(moduleHeader?: string, zoneHeader?: string, storeId?: string, categoryId?: string, type?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    getNewArrival(moduleHeader?: string, zoneHeader?: string, type?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    getPopular(moduleHeader?: string, zoneHeader?: string, type?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    getMostReviewed(moduleHeader?: string, zoneHeader?: string, type?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    getDiscounted(moduleHeader?: string, zoneHeader?: string, type?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    getSetMenus(moduleHeader?: string, zoneHeader?: string): Promise<any[]>;
    getRecommended(moduleHeader?: string, zoneHeader?: string, storeId?: string, type?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    getPopularBasicProducts(moduleHeader?: string, zoneHeader?: string, productId?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    getCartSuggestProducts(moduleHeader?: string, zoneHeader?: string, storeId?: string, limit?: string): Promise<any[]>;
    getStoreConditionProducts(moduleHeader?: string, zoneHeader?: string, storeId?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    search(name?: string, moduleHeader?: string, zoneHeader?: string, categoryId?: string, categoryIdsRaw?: string, storeId?: string, type?: string, minPrice?: string, maxPrice?: string, ratingCount?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
        categories: {
            id: bigint;
            image: string;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            slug: string | null;
            module_id: bigint;
            featured: number;
            parent_id: number;
            position: number;
            priority: number;
        }[];
    }>;
    searchSuggestion(name?: string, moduleHeader?: string, zoneHeader?: string): Promise<{
        items: {
            image_full_url: string | null;
            id: bigint;
            image: string | null;
            name: string | null;
            price: import("@prisma/client/runtime/library").Decimal;
        }[];
        stores: {
            logo_full_url: string | null;
            id: bigint;
            name: string;
            logo: string | null;
        }[];
    }>;
    itemOrStoreSearch(name?: string, moduleHeader?: string, zoneHeader?: string): Promise<{
        items: any[];
        stores: any[];
    }>;
    getProducts(moduleHeader?: string, zoneHeader?: string, storeId?: string, categoryId?: string, type?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        products: any[];
    }>;
    getDetails(id: string): Promise<any>;
    getRelated(itemId: string): Promise<any[]>;
    getRelatedStoreItems(itemId: string): Promise<any[]>;
    getReviews(itemId: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        reviews: {
            customer: {
                image_full_url: string | null;
                f_name: string | null;
                l_name: string | null;
                id: bigint;
                image: string | null;
            } | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number | null;
            user_id: bigint;
            module_id: bigint;
            item_id: bigint;
            store_id: bigint | null;
            rating: number;
            comment: string | null;
            order_id: bigint | null;
            item_campaign_id: bigint | null;
            attachment: string | null;
            reply: string | null;
            review_id: string | null;
            replied_at: Date | null;
        }[];
    }>;
    getRating(itemId: string): Promise<number>;
    submitReview(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
}
