import { PrismaService } from '../../prisma/prisma.service';
export declare class AdminSettingsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private getConfiguredLanguages;
    private parsePgPolygon;
    private syncZoneTranslations;
    zonesList(search?: string): Promise<{
        total: number;
        languages: string[];
        data: {
            polygon: {
                lat: number;
                lng: number;
            }[];
            vendors_count: number;
            deliverymen_count: number;
            id: bigint;
            name: string;
            status: number;
            created_at: Date | null;
            cash_on_delivery: number;
            digital_payment: number;
            increased_delivery_fee: number;
            increased_delivery_fee_status: number;
            increase_delivery_charge_message: string | null;
            offline_payment: number;
            display_name: string | null;
        }[];
    }>;
    zoneDetail(id: string): Promise<{
        languages: string[];
        all_modules: {
            id: bigint;
            status: number;
            module_name: string;
            module_type: string;
        }[];
        module_zones: {
            id: bigint;
            zone_id: bigint;
            minimum_shipping_charge: number | null;
            module_id: bigint;
            per_km_shipping_charge: number | null;
            maximum_shipping_charge: number | null;
            maximum_cod_order_amount: number | null;
        }[];
        data: {
            polygon: {
                lat: number;
                lng: number;
            }[];
            translations: Record<string, {
                name: string;
                display_name: string;
            }>;
            id: bigint;
            name: string;
            status: number;
            cash_on_delivery: number;
            digital_payment: number;
            increased_delivery_fee: number;
            increased_delivery_fee_status: number;
            increase_delivery_charge_message: string | null;
            offline_payment: number;
            display_name: string | null;
        };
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
        translations?: Record<string, {
            name?: string;
            display_name?: string;
        }>;
    }): Promise<{
        message: string;
    }>;
    updateZone(id: string, b: {
        name: string;
        display_name?: string;
        coordinates?: Array<{
            lat: number;
            lng: number;
        }>;
        translations?: Record<string, {
            name?: string;
            display_name?: string;
        }>;
    }): Promise<{
        message: string;
    }>;
    updateZoneModuleSetup(id: string, b: {
        cash_on_delivery?: boolean | number;
        digital_payment?: boolean | number;
        offline_payment?: boolean | number;
        increased_delivery_fee_status?: boolean | number;
        increased_delivery_fee?: number | string;
        increase_delivery_charge_message?: string;
        modules?: Array<{
            module_id: string | number;
            per_km_shipping_charge?: number | string | null;
            minimum_shipping_charge?: number | string | null;
            maximum_shipping_charge?: number | string | null;
            maximum_cod_order_amount?: number | string | null;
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
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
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
    subPackages(search?: string, timeFilter?: string): Promise<{
        total: number;
        data: {
            total_earning: number;
            current_subscriber: number;
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            default: number;
            module_type: string;
            package_name: string;
            price: number;
            validity: number;
            max_order: string;
            max_product: string;
            pos: number;
            mobile_app: number;
            chat: number;
            review: number;
            self_delivery: number;
            colour: string | null;
            text: string | null;
        }[];
    }>;
    subPackageDetail(id: string): Promise<{
        data: {
            active_subscribers: number;
            total_subscribers: number;
            total_earning: number;
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            default: number;
            module_type: string;
            package_name: string;
            price: number;
            validity: number;
            max_order: string;
            max_product: string;
            pos: number;
            mobile_app: number;
            chat: number;
            review: number;
            self_delivery: number;
            colour: string | null;
            text: string | null;
        };
        transactions: {
            paid_amount: number;
            store_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            package_id: bigint;
            store_id: bigint;
            price: number;
            validity: number;
            store_subscription_id: bigint | null;
            previous_due: number;
            payment_method: string;
            payment_status: string;
            reference: string | null;
            discount: number;
            package_details: string;
            created_by: string;
            is_trial: number;
            transaction_status: number;
            plan_type: string;
        }[];
    }>;
    createSubPackage(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            default: number;
            module_type: string;
            package_name: string;
            price: number;
            validity: number;
            max_order: string;
            max_product: string;
            pos: number;
            mobile_app: number;
            chat: number;
            review: number;
            self_delivery: number;
            colour: string | null;
            text: string | null;
        };
    }>;
    updateSubPackage(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            default: number;
            module_type: string;
            package_name: string;
            price: number;
            validity: number;
            max_order: string;
            max_product: string;
            pos: number;
            mobile_app: number;
            chat: number;
            review: number;
            self_delivery: number;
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
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            package_id: bigint;
            store_id: bigint;
            validity: number;
            max_order: string;
            max_product: string;
            pos: number;
            mobile_app: number;
            chat: number;
            review: number;
            self_delivery: number;
            is_trial: number;
            expiry_date: Date;
            total_package_renewed: number;
            renewed_at: Date | null;
            is_canceled: number;
            canceled_by: string;
        }[];
    }>;
    subscriberDetail(storeId: string): Promise<{
        store: {
            id: bigint;
            name: string;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            phone: string;
            email: string | null;
            is_new: number | null;
            logo: string | null;
            latitude: string | null;
            longitude: string | null;
            address: string | null;
            footer_text: string | null;
            minimum_order: import("@prisma/client/runtime/library").Decimal;
            comission: import("@prisma/client/runtime/library").Decimal | null;
            schedule_order: number;
            vendor_id: bigint;
            free_delivery: number;
            rating: string | null;
            cover_photo: string | null;
            delivery: number;
            take_away: number;
            item_section: number;
            tax: import("@prisma/client/runtime/library").Decimal | null;
            zone_id: bigint | null;
            reviews_section: number;
            active: number;
            off_day: string;
            gst: string | null;
            self_delivery_system: number;
            pos_system: number;
            minimum_shipping_charge: import("@prisma/client/runtime/library").Decimal;
            delivery_time: string | null;
            veg: number;
            non_veg: number;
            order_count: number;
            total_order: number;
            module_id: bigint;
            order_place_to_schedule_interval: number | null;
            featured: number;
            per_km_shipping_charge: number;
            prescription_order: number;
            slug: string | null;
            maximum_shipping_charge: number | null;
            cutlery: number;
            meta_title: string | null;
            meta_description: string | null;
            meta_image: string | null;
            announcement: number;
            announcement_message: string | null;
            store_business_model: string;
            package_id: bigint | null;
            pickup_zone_id: string | null;
            comment: string | null;
            gst_number: string | null;
            gst_image: string | null;
            aadhaar_number: string | null;
            aadhaar_image: string | null;
            msme_number: string | null;
            msme_image: string | null;
            pan_number: string | null;
            pan_image: string | null;
            fssai_number: string | null;
            fssai_image: string | null;
        };
        owner: {
            id: bigint;
            phone: string;
            email: string;
            f_name: string;
            l_name: string | null;
            image: string | null;
        } | null;
        subscription: {
            is_expired: boolean;
            package_name: string;
            package_price: number;
            package_validity: number;
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            package_id: bigint;
            store_id: bigint;
            validity: number;
            max_order: string;
            max_product: string;
            pos: number;
            mobile_app: number;
            chat: number;
            review: number;
            self_delivery: number;
            is_trial: number;
            expiry_date: Date;
            total_package_renewed: number;
            renewed_at: Date | null;
            is_canceled: number;
            canceled_by: string;
        } | null;
        current_package: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            default: number;
            module_type: string;
            package_name: string;
            price: number;
            validity: number;
            max_order: string;
            max_product: string;
            pos: number;
            mobile_app: number;
            chat: number;
            review: number;
            self_delivery: number;
            colour: string | null;
            text: string | null;
        } | null;
        total_bill: number;
        number_of_uses: number;
        transactions: {
            package_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            package_id: bigint;
            store_id: bigint;
            price: number;
            validity: number;
            store_subscription_id: bigint | null;
            previous_due: number;
            payment_method: string;
            payment_status: string;
            reference: string | null;
            paid_amount: number;
            discount: number;
            package_details: string;
            created_by: string;
            is_trial: number;
            transaction_status: number;
            plan_type: string;
        }[];
        packages: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            default: number;
            module_type: string;
            package_name: string;
            price: number;
            validity: number;
            max_order: string;
            max_product: string;
            pos: number;
            mobile_app: number;
            chat: number;
            review: number;
            self_delivery: number;
            colour: string | null;
            text: string | null;
        }[];
    }>;
    changeSubscriberPlan(storeId: string, body: {
        package_id: number;
        payment_method?: string;
    }): Promise<{
        message: string;
        subscription: any;
    }>;
    socialMediaList(): Promise<{
        total: number;
        data: {
            id: bigint;
            name: string;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            link: string;
        }[];
    }>;
    createSocialMedia(b: {
        name: string;
        link: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            name: string;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            link: string;
        };
    }>;
    updateSocialMedia(id: string, b: {
        name?: string;
        link?: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            name: string;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            link: string;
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
            type: string | null;
            key: string | null;
            value: string | null;
        }[];
    }>;
    saveDataSettings(body: {
        type?: string;
        items: Record<string, any>;
    }): Promise<{
        message: string;
    }>;
    uploadLandingImage(file?: Express.Multer.File, type?: string, key?: string): Promise<{
        message: string;
        filename: string;
        url: string;
    }>;
    adminPromoBanners(): Promise<{
        total: number;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
            sub_title: string | null;
        }[];
    }>;
    createAdminPromoBanner(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
            sub_title: string | null;
        };
    }>;
    updateAdminPromoBanner(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
            sub_title: string | null;
        };
    }>;
    toggleAdminPromoBanner(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteAdminPromoBanner(id: string): Promise<{
        message: string;
    }>;
    adminFeatures(): Promise<{
        total: number;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
            sub_title: string | null;
        }[];
    }>;
    createAdminFeature(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
            sub_title: string | null;
        };
    }>;
    updateAdminFeature(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
            sub_title: string | null;
        };
    }>;
    toggleAdminFeature(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteAdminFeature(id: string): Promise<{
        message: string;
    }>;
    adminCriteria(): Promise<{
        total: number;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
        }[];
    }>;
    createAdminCriteria(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
        };
    }>;
    updateAdminCriteria(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
        };
    }>;
    toggleAdminCriteria(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteAdminCriteria(id: string): Promise<{
        message: string;
    }>;
    adminTestimonials(): Promise<{
        total: number;
        data: {
            id: bigint;
            name: string | null;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            review: string | null;
            designation: string | null;
            reviewer_image: string | null;
            company_image: string | null;
        }[];
    }>;
    createAdminTestimonial(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            name: string | null;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            review: string | null;
            designation: string | null;
            reviewer_image: string | null;
            company_image: string | null;
        };
    }>;
    updateAdminTestimonial(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            name: string | null;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            review: string | null;
            designation: string | null;
            reviewer_image: string | null;
            company_image: string | null;
        };
    }>;
    toggleAdminTestimonial(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteAdminTestimonial(id: string): Promise<{
        message: string;
    }>;
    reactTestimonials(): Promise<{
        total: number;
        data: {
            id: bigint;
            name: string | null;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            review: string | null;
            designation: string | null;
            reviewer_image: string | null;
            company_image: string | null;
        }[];
    }>;
    createReactTestimonial(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            name: string | null;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            review: string | null;
            designation: string | null;
            reviewer_image: string | null;
            company_image: string | null;
        };
    }>;
    updateReactTestimonial(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            name: string | null;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            review: string | null;
            designation: string | null;
            reviewer_image: string | null;
            company_image: string | null;
        };
    }>;
    toggleReactTestimonial(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteReactTestimonial(id: string): Promise<{
        message: string;
    }>;
    flutterCriteria(): Promise<{
        total: number;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
        }[];
    }>;
    createFlutterCriteria(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
        };
    }>;
    updateFlutterCriteria(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            image: string | null;
            title: string | null;
        };
    }>;
    toggleFlutterCriteria(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteFlutterCriteria(id: string): Promise<{
        message: string;
    }>;
    offlinePayments(status?: string, search?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            method_name: string;
            method_fields: string;
            method_informations: string;
        }[];
    }>;
    createOfflinePayment(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            method_name: string;
            method_fields: string;
            method_informations: string;
        };
    }>;
    updateOfflinePayment(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            method_name: string;
            method_fields: string;
            method_informations: string;
        };
    }>;
    toggleOfflinePayment(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteOfflinePayment(id: string): Promise<{
        message: string;
    }>;
    getAddonSettings(type?: string): Promise<{
        total: number;
        data: {
            id: string;
            created_at: Date | null;
            updated_at: Date | null;
            key_name: string | null;
            live_values: string | null;
            test_values: string | null;
            settings_type: string | null;
            mode: string;
            is_active: number;
            additional_data: string | null;
        }[];
    }>;
    upsertAddonSetting(keyName: string, b: any): Promise<{
        message: string;
        data: {
            id: string;
            created_at: Date | null;
            updated_at: Date | null;
            key_name: string | null;
            live_values: string | null;
            test_values: string | null;
            settings_type: string | null;
            mode: string;
            is_active: number;
            additional_data: string | null;
        };
    }>;
    getFcmMessages(moduleType?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            key: string | null;
            module_type: string | null;
            message: string | null;
        }[];
    }>;
    saveFcmMessages(body: {
        module_type: string;
        messages: Array<{
            key: string;
            message: string;
            status: number;
        }>;
    }): Promise<{
        message: string;
    }>;
    notificationSettings(userType?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string | null;
            key: string | null;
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
    cleanDbTables(body: {
        tables?: string[];
    }): Promise<{
        message: string;
        cleaned: string[];
    }>;
    getEmailTemplates(type?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            logo: string | null;
            footer_text: string | null;
            image: string | null;
            type: string | null;
            icon: string | null;
            title: string | null;
            body: string | null;
            background_image: string | null;
            button_name: string | null;
            button_url: string | null;
            copyright_text: string | null;
            email_type: string | null;
            email_template: string | null;
            privacy: number;
            refund: number;
            cancelation: number;
            contact: number;
            facebook: number;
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
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            logo: string | null;
            footer_text: string | null;
            image: string | null;
            type: string | null;
            icon: string | null;
            title: string | null;
            body: string | null;
            background_image: string | null;
            button_name: string | null;
            button_url: string | null;
            copyright_text: string | null;
            email_type: string | null;
            email_template: string | null;
            privacy: number;
            refund: number;
            cancelation: number;
            contact: number;
            facebook: number;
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
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            reason: string;
            user_type: string;
        }[];
    }>;
    createCancelReason(b: {
        reason: string;
        user_type: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            reason: string;
            user_type: string;
        };
    }>;
    uploadBusinessImages(files?: {
        logo?: Express.Multer.File[];
        icon?: Express.Multer.File[];
    }): Promise<{
        message: string;
        data: Record<string, string>;
    }>;
    updateCancelReason(id: string, b: {
        reason: string;
        user_type?: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            reason: string;
            user_type: string;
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
            status: number | null;
            created_at: Date | null;
            updated_at: Date | null;
            reason: string;
        }[];
    }>;
    createRefundReason(b: {
        reason: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number | null;
            created_at: Date | null;
            updated_at: Date | null;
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
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            message: string | null;
        }[];
    }>;
    createAutomatedMessage(b: {
        message: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            message: string | null;
        };
    }>;
    updateAutomatedMessage(id: string, b: {
        message: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            status: number;
            created_at: Date | null;
            updated_at: Date | null;
            message: string | null;
        };
    }>;
    toggleAutomatedMessage(id: string, status: number): Promise<{
        message: string;
    }>;
    deleteAutomatedMessage(id: string): Promise<{
        message: string;
    }>;
}
