import type { Response } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
import { UserAccessTokenService } from '../../../user/auth/V1/token/user-access-token.service';
export declare class CartV1Controller {
    private readonly prisma;
    private readonly tokenService;
    constructor(prisma: PrismaService, tokenService: UserAccessTokenService);
    private formatCartRows;
    getCarts(req: any, guestId?: string, moduleHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    addToCart(req: any, body: any, moduleHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    updateCart(req: any, body: any, moduleHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    removeCartItem(req: any, cartId?: string, guestId?: string, moduleHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    clearCart(req: any, guestId?: string, moduleHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    getWishlist(req: any, zoneHeader?: string, moduleHeader?: string, latHeader?: string, lngHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    addWishlist(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    removeWishlist(req: any, itemId?: string, storeId?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    walletTransactions(req: any, limit?: string, offset?: string, type?: string): Promise<{
        total_size: number;
        limit: string;
        offset: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            user_id: bigint | null;
            transaction_id: string;
            credit: import("@prisma/client/runtime/library").Decimal;
            debit: import("@prisma/client/runtime/library").Decimal;
            admin_bonus: import("@prisma/client/runtime/library").Decimal;
            balance: import("@prisma/client/runtime/library").Decimal;
            transaction_type: string | null;
            reference: string | null;
        }[];
    }>;
    loyaltyTransactions(req: any, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: string;
        offset: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            user_id: bigint | null;
            transaction_id: string;
            credit: import("@prisma/client/runtime/library").Decimal;
            debit: import("@prisma/client/runtime/library").Decimal;
            balance: import("@prisma/client/runtime/library").Decimal;
            transaction_type: string | null;
            reference: string | null;
        }[];
    }>;
    customerNotifications(req: any, zoneHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    private fetchValidCoupons;
    listAllCoupons(req: any, zoneHeader?: string, moduleHeader?: string, customerId?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    listCoupons(req: any, zoneHeader?: string, moduleHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    applyCoupon(req: any, code?: string, storeId?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    listCashback(req: any): Promise<{
        id: bigint;
        created_at: Date | null;
        updated_at: Date | null;
        status: number;
        title: string;
        start_date: Date | null;
        end_date: Date | null;
        min_purchase: number;
        max_discount: number;
        customer_id: string | null;
        cashback_type: string;
        same_user_limit: number;
        total_used: number;
        cashback_amount: number;
        is_rental: number;
    }[]>;
    getCashback(req: any, amountStr?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
}
