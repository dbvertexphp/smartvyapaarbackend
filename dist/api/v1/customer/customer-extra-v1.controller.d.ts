import type { Response } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
export declare class CustomerExtraV1Controller {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private ensureUserInfo;
    getCustomer(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    externalUpdateCustomer(body: any): Promise<{
        status: boolean;
        message: string;
    }>;
    updateZone(req: any, zoneHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    updateInterest(req: any, body: any, moduleId?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    updateFirebaseToken(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    getSuggestedItems(req: any, zoneHeader?: string, moduleHeader?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    reviewReminder(req: any): Promise<{
        order_id: null;
        images: never[];
    } | {
        order_id: number;
        images: (string | null)[];
    }>;
    reviewReminderCancel(orderId?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    listConversations(req: any, limit?: string, offset?: string, type?: string): Promise<{
        type: string | null;
        total_size: number;
        limit: number;
        offset: number;
        conversations: {
            sender: {
                image_full_url: string | null;
                email: string | null;
                f_name: string | null;
                l_name: string | null;
                phone: string | null;
                id: bigint;
                image: string | null;
                created_at: Date | null;
                updated_at: Date | null;
                user_id: bigint | null;
                admin_id: bigint | null;
                vendor_id: bigint | null;
                deliveryman_id: bigint | null;
            } | null;
            receiver: {
                image_full_url: string | null;
                email: string | null;
                f_name: string | null;
                l_name: string | null;
                phone: string | null;
                id: bigint;
                image: string | null;
                created_at: Date | null;
                updated_at: Date | null;
                user_id: bigint | null;
                admin_id: bigint | null;
                vendor_id: bigint | null;
                deliveryman_id: bigint | null;
            } | null;
            last_message: {
                message: string | null;
                id: bigint;
                created_at: Date | null;
                updated_at: Date | null;
                order_id: bigint | null;
                sender_id: bigint | null;
                conversation_id: bigint | null;
                file: string | null;
                is_seen: number;
            } | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            sender_id: bigint;
            sender_type: string;
            receiver_id: bigint;
            receiver_type: string;
            last_message_id: bigint | null;
            last_message_time: Date | null;
            unread_message_count: number;
        }[];
    }>;
    searchConversations(req: any, name?: string, limit?: string, offset?: string, res?: Response): Promise<Response<any, Record<string, any>>>;
    conversationMessages(req: any, convId?: string, adminId?: string, vendorId?: string, dmId?: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        status: boolean;
        messages: {
            file_full_url: (string | null)[];
            message: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            order_id: bigint | null;
            sender_id: bigint | null;
            conversation_id: bigint | null;
            file: string | null;
            is_seen: number;
        }[];
        conversation: any;
    }>;
    sendMessage(req: any, body: any, files?: Express.Multer.File[]): Promise<{
        status: boolean;
        message: string;
    } | {
        message: string;
        total_size: number;
        limit: number;
        offset: number;
        status: boolean;
        messages: {
            file_full_url: (string | null)[];
            message: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            order_id: bigint | null;
            sender_id: bigint | null;
            conversation_id: bigint | null;
            file: string | null;
            is_seen: number;
        }[];
        conversation: any;
    }>;
    pointTransfer(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    getWalletBonuses(): Promise<{
        id: bigint;
        created_at: Date | null;
        updated_at: Date | null;
        status: number;
        description: string | null;
        title: string;
        bonus_type: string;
        bonus_amount: number;
        minimum_add_amount: number;
        maximum_bonus_amount: number;
        start_date: Date | null;
        end_date: Date | null;
    }[]>;
    addFund(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    transferMartToDrivemond(req: any, body: any, res: Response): Promise<Response<any, Record<string, any>>>;
    transferMartFromDrivemond(body: any): Promise<{
        status: boolean;
        data: {
            error_code: number;
            message: string;
        };
    }>;
    getDmReviews(dmId: string): Promise<{
        attachment: never[];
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
        rating: number;
        comment: string | null;
        delivery_man_id: bigint;
        order_id: bigint;
    }[]>;
    getDmRating(dmId: string): Promise<number>;
    submitDmReview(req: any, body: any, files?: Express.Multer.File[], res?: Response): Promise<Response<any, Record<string, any>>>;
    getDeliveryManLastLocation(orderId: string, res: Response): Promise<Response<any, Record<string, any>>>;
}
