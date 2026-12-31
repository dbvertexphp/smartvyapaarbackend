import type { Response } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
import { UserAccessTokenService } from '../../../user/auth/V1/token/user-access-token.service';
export declare class OrderV1Controller {
    private readonly prisma;
    private readonly tokenService;
    constructor(prisma: PrismaService, tokenService: UserAccessTokenService);
    private enrichOrders;
    cancellationReasons(type?: string, userType?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: string;
        offset: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            user_type: string;
            reason: string;
        }[];
    }>;
    automatedMessages(limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: string;
        offset: string;
        data: {
            message: string | null;
            id: bigint;
        }[];
    }>;
    parcelInstructions(limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: string;
        offset: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            instruction: string;
        }[];
    }>;
    mostTips(): Promise<{
        most_tips_amount: number | null;
    }>;
    orderAgain(req: any, zoneHeader?: string, moduleHeader?: string, latHeader?: string, lngHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    listOrders(req: any, guestId?: string, limit?: string, offset?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    runningOrders(req: any, guestId?: string, limit?: string, offset?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    orderDetails(req: any, orderId?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    getInvoiceDownloadUrl(id: string, res: Response): Promise<Response<any, Record<string, any>>>;
    placeOrder(req: any, body: any, moduleHeader?: string, zoneHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    prescriptionPlaceOrder(req: any, body: any, moduleHeader?: string, zoneHeader?: string, files?: Express.Multer.File[], res?: Response): Promise<Response<any, Record<string, any>>>;
    cancelOrder(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    refundRequest(req: any, body: any, files?: Express.Multer.File[], res?: Response): Promise<Response<any, Record<string, any>>>;
    refundReasons(): Promise<{
        refund_reasons: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number | null;
            reason: string;
        }[];
    }>;
    trackOrder(req: any, orderId?: string, contactNumber?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    updatePaymentMethod(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    offlinePayment(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    updateOfflinePaymentInfo(body: any, res: Response): Promise<Response<any, Record<string, any>>>;
}
