import { PrismaService } from '../../../prisma/prisma.service';
export declare class StoreV1Controller {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private buildWhere;
    private sortAndFormat;
    getStores(filterData: string, moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    getLatest(moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    getPopular(moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    getRecommended(moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    getDiscounted(moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    getTopRated(moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    getTopOfferNearMe(moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    getCombinedStoreData(moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, filterData?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    search(name?: string, moduleHeader?: string, zoneHeader?: string, latHeader?: string, lngHeader?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        stores: any[];
    }>;
    getDetails(id: string, latHeader?: string, lngHeader?: string): Promise<any>;
    getPopularItems(id: string): Promise<any[]>;
    getReviews(storeId: string, limit?: string, offset?: string): Promise<{
        customer: {
            image_full_url: string | null;
            f_name: string | null;
            l_name: string | null;
            id: bigint;
            image: string | null;
        } | null;
        item: {
            image_full_url: string | null;
            id: bigint;
            image: string | null;
            name: string | null;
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
    }[]>;
}
