import { PrismaService } from '../../prisma/prisma.service';
export declare class AdminPromotionsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    sidebarCounts(moduleId?: string): Promise<{
        all: number;
        scheduled: number;
        pending: number;
        accepted: number;
        processing: number;
        item_on_the_way: number;
        delivered: number;
        canceled: number;
        failed: number;
        refunded: number;
        offline: number;
        refund_requested: number;
        ad_requests: number;
    }>;
    posExtraCharge(distStr?: string, selfDelStr?: string): Promise<{
        extra_charges: number;
        vehicle_id: number | null;
    }>;
    posCustomerData(id: string): Promise<{
        data: null;
    } | {
        data: {
            id: number;
            customer_name: string;
            customer_phone: string | null;
            customer_email: string | null;
            wallet_balance: number;
            image: string | null;
        };
    }>;
    posCreateCustomer(b: any): Promise<{
        message: string;
        customer: {
            email: string | null;
            password: string | null;
            f_name: string | null;
            l_name: string | null;
            phone: string | null;
            id: bigint;
            image: string | null;
            remember_token: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            status: number;
            ref_code: string | null;
            cm_firebase_token: string | null;
            is_phone_verified: number;
            email_verified_at: Date | null;
            interest: string | null;
            order_count: number;
            login_medium: string | null;
            social_id: string | null;
            wallet_balance: import("@prisma/client/runtime/library").Decimal;
            loyalty_point: import("@prisma/client/runtime/library").Decimal;
            current_language_key: string | null;
            ref_by: bigint | null;
            temp_token: string | null;
            module_ids: string | null;
            is_email_verified: number;
            is_from_pos: number;
            login_date: string | null;
        };
    }>;
    placePosOrder(body: any): Promise<{
        message: string;
        order: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            distance: number;
            otp: string | null;
            is_guest: number;
            user_id: bigint | null;
            module_id: bigint;
            pending: Date | null;
            accepted: Date | null;
            confirmed: Date | null;
            processing: Date | null;
            handover: Date | null;
            picked_up: Date | null;
            store_id: bigint | null;
            delivery_time: string | null;
            prescription_order: number;
            cutlery: number;
            additional_charge: number;
            order_amount: import("@prisma/client/runtime/library").Decimal;
            coupon_discount_amount: import("@prisma/client/runtime/library").Decimal;
            coupon_discount_title: string | null;
            payment_status: string;
            order_status: string;
            total_tax_amount: import("@prisma/client/runtime/library").Decimal;
            payment_method: string | null;
            transaction_reference: string | null;
            delivery_address_id: bigint | null;
            delivery_man_id: bigint | null;
            coupon_code: string | null;
            order_note: string | null;
            order_type: string;
            checked: number;
            delivery_charge: import("@prisma/client/runtime/library").Decimal;
            schedule_at: Date | null;
            callback: string | null;
            delivered: Date | null;
            canceled: Date | null;
            refund_requested: Date | null;
            refunded: Date | null;
            delivery_address: string | null;
            scheduled: number;
            store_discount_amount: import("@prisma/client/runtime/library").Decimal;
            original_delivery_charge: import("@prisma/client/runtime/library").Decimal;
            failed: Date | null;
            adjusment: import("@prisma/client/runtime/library").Decimal;
            edited: number;
            order_attachment: string | null;
            parcel_category_id: bigint | null;
            receiver_details: string | null;
            charge_payer: string | null;
            dm_tips: number;
            free_delivery_by: string | null;
            refund_request_canceled: Date | null;
            tax_status: string | null;
            dm_vehicle_id: bigint | null;
            cancellation_reason: string | null;
            canceled_by: string | null;
            coupon_created_by: string | null;
            discount_on_product_by: string;
            processing_time: string | null;
            unavailable_item_note: string | null;
            delivery_instruction: string | null;
            tax_percentage: number | null;
            order_proof: string | null;
            partially_paid_amount: number;
            flash_admin_discount_amount: number;
            flash_store_discount_amount: number;
            cash_back_id: bigint | null;
            extra_packaging_amount: number;
            ref_bonus_amount: number;
        };
    }>;
    listRefunds(status?: string, search?: string, moduleId?: string, zoneId?: string, storeId?: string, orderType?: string, fromDate?: string, toDate?: string): Promise<{
        total: number;
        data: {
            module_id: number | null;
            zone_id: number | null;
            store_id: number | null;
            order_type: string;
            customer_name: string;
            customer_phone: string;
            store_name: string;
            item_quantity: number;
            order_status: string;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            user_id: bigint;
            order_id: bigint;
            customer_reason: string | null;
            customer_note: string | null;
            admin_note: string | null;
            refund_amount: import("@prisma/client/runtime/library").Decimal;
            refund_status: string;
            refund_method: string;
        }[];
    }>;
    updateRefundStatus(id: string, body: {
        refund_status: string;
        admin_note?: string;
    }): Promise<{
        message: string;
        refund: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            user_id: bigint;
            order_status: string;
            order_id: bigint;
            customer_reason: string | null;
            customer_note: string | null;
            admin_note: string | null;
            refund_amount: import("@prisma/client/runtime/library").Decimal;
            refund_status: string;
            refund_method: string;
        };
    }>;
    listRefundReasons(): Promise<{
        refund_active_status: boolean;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number | null;
            reason: string;
        }[];
    }>;
    createRefundReason(body: {
        reason: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number | null;
            reason: string;
        };
    }>;
    updateRefundReason(id: string, body: {
        reason: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number | null;
            reason: string;
        };
    }>;
    toggleRefundReason(id: string, body: {
        status: number;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number | null;
            reason: string;
        };
    }>;
    deleteRefundReason(id: string): Promise<{
        message: string;
    }>;
    toggleRefundMode(body: {
        refund_active_status: boolean;
    }): Promise<{
        message: string;
        refund_active_status: boolean;
    }>;
    listFlashSales(search?: string, moduleId?: string, page?: string, limit?: string): Promise<{
        total: number;
        page: number;
        limit: number;
        languages: string[];
        data: {
            active_products: number;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            module_id: bigint;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            is_publish: number;
            admin_discount_percentage: number;
            vendor_discount_percentage: number;
        }[];
    }>;
    getFlashSaleAvailableItems(moduleId?: string, zoneId?: string, flashSaleId?: string, search?: string): Promise<{
        data: {
            store_name: string;
            id: bigint;
            image: string | null;
            name: string | null;
            price: import("@prisma/client/runtime/library").Decimal;
            store_id: bigint;
            stock: number | null;
        }[];
    }>;
    getFlashSaleById(id: string): Promise<{
        data: {
            translations: Record<string, string>;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            module_id: bigint;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            is_publish: number;
            admin_discount_percentage: number;
            vendor_discount_percentage: number;
        };
        languages: string[];
    }>;
    createFlashSale(body: any): Promise<{
        message: string;
        flash_sale: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            module_id: bigint;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            is_publish: number;
            admin_discount_percentage: number;
            vendor_discount_percentage: number;
        };
    }>;
    updateFlashSale(id: string, body: any): Promise<{
        message: string;
        flash_sale: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            module_id: bigint;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            is_publish: number;
            admin_discount_percentage: number;
            vendor_discount_percentage: number;
        };
    }>;
    listFlashSaleItems(id: string, search?: string, page?: string, limit?: string): Promise<{
        flash_sale: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            module_id: bigint;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            is_publish: number;
            admin_discount_percentage: number;
            vendor_discount_percentage: number;
        };
        total: number;
        page: number;
        limit: number;
        data: {
            item: {
                store: {
                    id: bigint;
                    name: string;
                } | null;
                image_full_url: string | null;
                id: bigint;
                image: string | null;
                name: string | null;
                price: import("@prisma/client/runtime/library").Decimal;
                store_id: bigint;
                stock: number | null;
            } | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            item_id: bigint;
            price: number;
            discount: number;
            discount_type: string;
            stock: number;
            flash_sale_id: bigint;
            sold: number;
            available_stock: number;
            discount_amount: number;
        }[];
    }>;
    addFlashSaleItem(id: string, body: any): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            item_id: bigint;
            price: number;
            discount: number;
            discount_type: string;
            stock: number;
            flash_sale_id: bigint;
            sold: number;
            available_stock: number;
            discount_amount: number;
        };
    }>;
    toggleFlashSaleItemStatus(itemId: string, body: {
        status: number;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            item_id: bigint;
            price: number;
            discount: number;
            discount_type: string;
            stock: number;
            flash_sale_id: bigint;
            sold: number;
            available_stock: number;
            discount_amount: number;
        };
    }>;
    removeFlashSaleItem(itemId: string): Promise<{
        message: string;
    }>;
    toggleFlashSalePublish(id: string, body: {
        is_publish: number;
    }): Promise<{
        message: string;
        flash_sale: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            module_id: bigint;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            is_publish: number;
            admin_discount_percentage: number;
            vendor_discount_percentage: number;
        };
    }>;
    deleteFlashSale(id: string): Promise<{
        message: string;
    }>;
    listOtherBanners(moduleId?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            key: string | null;
            value: string | null;
            type: string | null;
            status: number;
            module_id: bigint;
        }[];
    }>;
    createOtherBanner(body: any, file?: Express.Multer.File): Promise<{
        message: string;
        banner: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            key: string | null;
            value: string | null;
            type: string | null;
            status: number;
            module_id: bigint;
        };
    }>;
    toggleOtherBanner(id: string, body: {
        status: number;
    }): Promise<{
        message: string;
        banner: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            key: string | null;
            value: string | null;
            type: string | null;
            status: number;
            module_id: bigint;
        };
    }>;
    deleteOtherBanner(id: string): Promise<{
        message: string;
    }>;
    listReferrals(fromDate?: string, toDate?: string, search?: string): Promise<{
        total: number;
        data: any[];
    }>;
    listNotifications(search?: string): Promise<{
        total: number;
        data: {
            zone_name: string;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            status: number;
            description: string | null;
            title: string | null;
            tergat: string | null;
        }[];
    }>;
    createNotification(body: any, file?: Express.Multer.File): Promise<{
        message: string;
        notification: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            status: number;
            description: string | null;
            title: string | null;
            tergat: string | null;
        };
    }>;
    updateNotification(id: string, body: any, file?: Express.Multer.File): Promise<{
        message: string;
        notification: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            status: number;
            description: string | null;
            title: string | null;
            tergat: string | null;
        };
    }>;
    toggleNotification(id: string, body: {
        status: number;
    }): Promise<{
        message: string;
        notification: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            status: number;
            description: string | null;
            title: string | null;
            tergat: string | null;
        };
    }>;
    deleteNotification(id: string): Promise<{
        message: string;
    }>;
    private computeAdActive;
    private getAdLanguages;
    private parseJsonRecord;
    private saveAdFile;
    private syncAdTranslations;
    private normalizeAdPriorities;
    getAdvertisementMeta(moduleId?: string): Promise<{
        total_adds: number;
        languages: string[];
    }>;
    listAdvertisements(mode?: string, adsType?: string, requestType?: string, status?: string, search?: string, moduleId?: string, page?: string, limit?: string): Promise<{
        total: number;
        page: number;
        limit: number;
        total_adds: number;
        ads_count: number;
        request_total_count: number;
        languages: string[];
        data: {
            active: number;
            store_name: string;
            store_email: string;
            store_logo: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            module_id: bigint | null;
            module_type: string | null;
            description: string | null;
            store_id: bigint;
            title: string | null;
            start_date: Date;
            end_date: Date;
            priority: number | null;
            add_type: string;
            pause_note: string | null;
            cancellation_note: string | null;
            cover_image: string | null;
            profile_image: string | null;
            video_attachment: string | null;
            is_rating_active: number;
            is_review_active: number;
            is_paid: number;
            is_updated: number;
            created_by_id: bigint;
            created_by_type: string;
        }[];
    }>;
    getAdvertisementDetails(id: string, moduleId?: string, requestPageType?: string): Promise<{
        data: {
            active: number;
            store: {
                zone_name: string;
                text: string;
                email: string | null;
                phone: string;
                id: bigint;
                zone_id: bigint | null;
                name: string;
                address: string | null;
                logo: string | null;
                total_order: number;
            } | null;
            title_translations: Record<string, string>;
            description_translations: Record<string, string>;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            module_id: bigint | null;
            module_type: string | null;
            description: string | null;
            store_id: bigint;
            title: string | null;
            start_date: Date;
            end_date: Date;
            priority: number | null;
            add_type: string;
            pause_note: string | null;
            cancellation_note: string | null;
            cover_image: string | null;
            profile_image: string | null;
            video_attachment: string | null;
            is_rating_active: number;
            is_review_active: number;
            is_paid: number;
            is_updated: number;
            created_by_id: bigint;
            created_by_type: string;
        };
        total_adds: number;
        next_id: number | null;
        previous_id: number | null;
        languages: string[];
    }>;
    createAdvertisement(body: any, files?: {
        cover_image?: Express.Multer.File[];
        profile_image?: Express.Multer.File[];
        video_attachment?: Express.Multer.File[];
    }): Promise<{
        type: string;
        message: string;
        advertisement: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            module_id: bigint | null;
            module_type: string | null;
            description: string | null;
            store_id: bigint;
            title: string | null;
            start_date: Date;
            end_date: Date;
            priority: number | null;
            add_type: string;
            pause_note: string | null;
            cancellation_note: string | null;
            cover_image: string | null;
            profile_image: string | null;
            video_attachment: string | null;
            is_rating_active: number;
            is_review_active: number;
            is_paid: number;
            is_updated: number;
            created_by_id: bigint;
            created_by_type: string;
        };
    }>;
    updateAdvertisement(id: string, body: any, files?: {
        cover_image?: Express.Multer.File[];
        profile_image?: Express.Multer.File[];
        video_attachment?: Express.Multer.File[];
    }): Promise<{
        message: string;
        advertisement: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            module_id: bigint | null;
            module_type: string | null;
            description: string | null;
            store_id: bigint;
            title: string | null;
            start_date: Date;
            end_date: Date;
            priority: number | null;
            add_type: string;
            pause_note: string | null;
            cancellation_note: string | null;
            cover_image: string | null;
            profile_image: string | null;
            video_attachment: string | null;
            is_rating_active: number;
            is_review_active: number;
            is_paid: number;
            is_updated: number;
            created_by_id: bigint;
            created_by_type: string;
        };
    }>;
    copyAdvertisement(id: string, body: any, files?: {
        cover_image?: Express.Multer.File[];
        profile_image?: Express.Multer.File[];
        video_attachment?: Express.Multer.File[];
    }): Promise<{
        message: string;
        advertisement: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            module_id: bigint | null;
            module_type: string | null;
            description: string | null;
            store_id: bigint;
            title: string | null;
            start_date: Date;
            end_date: Date;
            priority: number | null;
            add_type: string;
            pause_note: string | null;
            cancellation_note: string | null;
            cover_image: string | null;
            profile_image: string | null;
            video_attachment: string | null;
            is_rating_active: number;
            is_review_active: number;
            is_paid: number;
            is_updated: number;
            created_by_id: bigint;
            created_by_type: string;
        };
    }>;
    updateAdvertisementStatus(id: string, body: {
        status: string;
        pause_note?: string;
        cancellation_note?: string;
        approved?: boolean | number;
    }): Promise<{
        message: string;
        advertisement: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            module_id: bigint | null;
            module_type: string | null;
            description: string | null;
            store_id: bigint;
            title: string | null;
            start_date: Date;
            end_date: Date;
            priority: number | null;
            add_type: string;
            pause_note: string | null;
            cancellation_note: string | null;
            cover_image: string | null;
            profile_image: string | null;
            video_attachment: string | null;
            is_rating_active: number;
            is_review_active: number;
            is_paid: number;
            is_updated: number;
            created_by_id: bigint;
            created_by_type: string;
        };
    }>;
    toggleAdvertisementPaidStatus(id: string): Promise<{
        message: string;
        advertisement: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            module_id: bigint | null;
            module_type: string | null;
            description: string | null;
            store_id: bigint;
            title: string | null;
            start_date: Date;
            end_date: Date;
            priority: number | null;
            add_type: string;
            pause_note: string | null;
            cancellation_note: string | null;
            cover_image: string | null;
            profile_image: string | null;
            video_attachment: string | null;
            is_rating_active: number;
            is_review_active: number;
            is_paid: number;
            is_updated: number;
            created_by_id: bigint;
            created_by_type: string;
        };
    }>;
    updateAdvertisementPriority(id: string, body: {
        priority_value?: number | string | null;
    }): Promise<{
        message: string;
    }>;
    updateAdvertisementDate(id: string, body: {
        start_date: string;
        end_date: string;
    }): Promise<{
        message: string;
        advertisement: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            module_id: bigint | null;
            module_type: string | null;
            description: string | null;
            store_id: bigint;
            title: string | null;
            start_date: Date;
            end_date: Date;
            priority: number | null;
            add_type: string;
            pause_note: string | null;
            cancellation_note: string | null;
            cover_image: string | null;
            profile_image: string | null;
            video_attachment: string | null;
            is_rating_active: number;
            is_review_active: number;
            is_paid: number;
            is_updated: number;
            created_by_id: bigint;
            created_by_type: string;
        };
    }>;
    deleteAdvertisement(id: string): Promise<{
        message: string;
    }>;
}
