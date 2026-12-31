import { PrismaService } from '../../prisma/prisma.service';
export declare class AdminSettingsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    zonesList(search?: string): Promise<{
        total: number;
        data: {
            polygon: {
                lat: number;
                lng: number;
            }[];
            vendors_count: number;
            deliverymen_count: number;
            id: bigint;
            created_at: Date | null;
            name: string;
            status: number;
            cash_on_delivery: number;
            digital_payment: number;
            offline_payment: number;
            display_name: string | null;
        }[];
    }>;
    toggleZone(id: string, b: {
        field: string;
        value: number;
    }): Promise<{
        message: string;
    }>;
    createZone(b: {
        name: string;
        display_name?: string;
        coordinates: Array<{
            lat: number;
            lng: number;
        }>;
    }): Promise<{
        message: string;
    }>;
    deleteZone(id: string): Promise<{
        message: string;
    }>;
    modulesList(search?: string, type?: string): Promise<{
        total: number;
        data: {
            total_vendors: number;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            module_name: string;
            module_type: string;
            thumbnail: string | null;
            stores_count: number;
            icon: string | null;
            theme_id: number;
            description: string | null;
            all_zone_service: number;
        }[];
    }>;
    toggleModule(id: string, status: number): Promise<{
        message: string;
    }>;
    subPackages(search?: string): Promise<{
        total: number;
        data: {
            total_earning: number;
            current_subscriber: number;
            default: number;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            price: number;
            module_type: string;
            review: number;
            pos: number;
            validity: number;
            max_order: string;
            max_product: string;
            mobile_app: number;
            chat: number;
            self_delivery: number;
            package_name: string;
            colour: string | null;
            text: string | null;
        }[];
    }>;
    createSubPackage(b: any): Promise<{
        message: string;
        data: {
            default: number;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            price: number;
            module_type: string;
            review: number;
            pos: number;
            validity: number;
            max_order: string;
            max_product: string;
            mobile_app: number;
            chat: number;
            self_delivery: number;
            package_name: string;
            colour: string | null;
            text: string | null;
        };
    }>;
    toggleSubPackage(id: string, status: number): Promise<{
        message: string;
    }>;
    subSubscribers(zoneId?: string, status?: string, search?: string): Promise<{
        total: number;
        kpis: {
            total_subscribed: number;
            active: number;
            expired: number;
            expiring_soon: number;
            total_transactions: number;
            total_earning: number;
            earned_this_month: number;
        };
        zones: {
            id: bigint;
            name: string;
        }[];
        data: {
            store_name: string;
            store_logo: string | null;
            zone_id: bigint | null;
            package_name: string;
            package_price: number;
            is_expired: boolean;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            store_id: bigint;
            package_id: bigint;
            review: number;
            canceled_by: string;
            pos: number;
            expiry_date: Date;
            validity: number;
            max_order: string;
            max_product: string;
            mobile_app: number;
            chat: number;
            self_delivery: number;
            is_trial: number;
            total_package_renewed: number;
            renewed_at: Date | null;
            is_canceled: number;
        }[];
    }>;
    socialMediaList(): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            link: string;
            status: number;
        }[];
    }>;
    createSocialMedia(b: {
        name: string;
        link: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            link: string;
            status: number;
        };
    }>;
    toggleSocialMedia(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteSocialMedia(id: string): Promise<{
        message: string;
    }>;
    getDataSettings(type?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            key: string | null;
            value: string | null;
            type: string | null;
        }[];
    }>;
    saveDataSettings(body: {
        type?: string;
        items: Record<string, string>;
    }): Promise<{
        message: string;
    }>;
    offlinePayments(status?: string, search?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            method_name: string;
            method_fields: string;
            method_informations: string;
        }[];
    }>;
    notificationSettings(userType?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            key: string | null;
            type: string | null;
            module_type: string;
            title: string | null;
            sub_title: string | null;
            mail_status: string;
            sms_status: string;
            push_notification_status: string;
        }[];
    }>;
    updateNotificationSetting(id: string, b: {
        field: string;
        value: string;
    }): Promise<{
        message: string;
    }>;
    dbTables(): Promise<{
        total: number;
        data: {
            name: string;
            table: string;
            count: number;
        }[];
    }>;
    getEmailTemplates(type?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            type: string | null;
            status: number;
            facebook: number;
            logo: string | null;
            cancelation: number;
            icon: string | null;
            footer_text: string | null;
            title: string | null;
            refund: number;
            body: string | null;
            background_image: string | null;
            button_name: string | null;
            button_url: string | null;
            copyright_text: string | null;
            email_type: string | null;
            email_template: string | null;
            privacy: number;
            contact: number;
            instagram: number;
            twitter: number;
            linkedin: number;
            pinterest: number;
            body_2: string | null;
        }[];
    }>;
    updateEmailTemplate(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            type: string | null;
            status: number;
            facebook: number;
            logo: string | null;
            cancelation: number;
            icon: string | null;
            footer_text: string | null;
            title: string | null;
            refund: number;
            body: string | null;
            background_image: string | null;
            button_name: string | null;
            button_url: string | null;
            copyright_text: string | null;
            email_type: string | null;
            email_template: string | null;
            privacy: number;
            contact: number;
            instagram: number;
            twitter: number;
            linkedin: number;
            pinterest: number;
            body_2: string | null;
        };
    }>;
    fileManager(folder?: string): Promise<{
        folder: string;
        folders: never[];
        files: never[];
        total: number;
        current_path?: undefined;
    } | {
        folder: string;
        current_path: string;
        folders: {
            name: string;
            path: string;
        }[];
        files: {
            name: string;
            path: string;
            url: string;
        }[];
        total: number;
    }>;
    cancelReasons(userType?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            user_type: string;
            reason: string;
        }[];
    }>;
    createCancelReason(b: {
        reason: string;
        user_type: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            user_type: string;
            reason: string;
        };
    }>;
    toggleCancelReason(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteCancelReason(id: string): Promise<{
        message: string;
    }>;
    refundReasons(): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number | null;
            reason: string;
        }[];
    }>;
    createRefundReason(b: {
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
    toggleRefundReason(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteRefundReason(id: string): Promise<{
        message: string;
    }>;
    automatedMessages(search?: string): Promise<{
        total: number;
        data: {
            message: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
        }[];
    }>;
    createAutomatedMessage(b: {
        message: string;
    }): Promise<{
        message: string;
        data: {
            message: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
        };
    }>;
    toggleAutomatedMessage(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteAutomatedMessage(id: string): Promise<{
        message: string;
    }>;
}
