import { PrismaService } from '../../prisma/prisma.service';
export declare class AdminExtrasController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    dispatchOverview(): Promise<{
        dm_stats: {
            active: number;
            inactive: number;
            suspended: number;
            fully_booked: number;
            available: number;
        };
        order_stats: {
            unassigned: number;
            accepted: number;
            out_for_delivery: number;
        };
        active_dms: {
            f_name: string | null;
            l_name: string | null;
            phone: string;
            id: bigint;
            image: string | null;
            zone_id: bigint | null;
            status: number;
            active: number;
            current_orders: number;
        }[];
        module_counts: {
            id: bigint;
            module_name: string;
            unassigned: number;
            ongoing: number;
            total: number;
        }[];
    }>;
    dispatchList(moduleId: string, type: string, search?: string): Promise<{
        total: number;
        data: {
            order_amount: number;
            store_name: string;
            customer_name: string | null;
            customer_phone: string | null;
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
        }[];
    }>;
    storeWithdrawList(search?: string, status?: string): Promise<{
        total: number;
        data: {
            amount: number;
            store_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            admin_id: bigint | null;
            vendor_id: bigint | null;
            delivery_man_id: bigint | null;
            approved: number;
            withdrawal_method_id: bigint | null;
            transaction_note: string | null;
            withdrawal_method_fields: string | null;
        }[];
    }>;
    usersOverview(zoneId?: string): Promise<{
        zones: {
            id: bigint;
            name: string;
        }[];
        totals: {
            customer: number;
            delivery_man: number;
            employee: number;
            pending_dm: number;
        };
        customer_stats: {
            active: number;
            newly_joined: number;
            blocked: number;
            growth: any[];
        };
        satisfaction: {
            total_reviews: number;
            positive: number;
            good: number;
            neutral: number;
            negative: number;
        };
        deliveryman_stats: {
            active: number;
            newly_joined: number;
            inactive: number;
            blocked: number;
        };
        top_deliveryman: {
            f_name: string | null;
            l_name: string | null;
            phone: string;
            id: bigint;
            image: string | null;
            order_count: number;
        }[];
    }>;
    listDeliveryMen(search?: string): Promise<{
        total: number;
        data: {
            email: string | null;
            f_name: string | null;
            l_name: string | null;
            phone: string;
            id: bigint;
            created_at: Date | null;
            zone_id: bigint | null;
            status: number;
            order_count: number;
            active: number;
            current_orders: number;
            application_status: string;
        }[];
    }>;
    createDeliveryMan(body: any): Promise<{
        message: string;
        delivery_man: {
            email: string | null;
            password: string;
            f_name: string | null;
            l_name: string | null;
            phone: string;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            type: string;
            status: number;
            otp: string | null;
            fcm_token: string | null;
            order_count: number;
            store_id: bigint | null;
            active: number;
            aadhaar_number: string | null;
            aadhaar_image: string | null;
            pan_number: string | null;
            pan_image: string | null;
            auth_token: string | null;
            identity_number: string | null;
            identity_type: string | null;
            identity_image: string | null;
            earning: number;
            current_orders: number;
            application_status: string;
            assigned_order_count: number;
            vehicle_id: bigint | null;
        };
    }>;
    toggleDeliveryManStatus(id: string, body: {
        status: number;
    }): Promise<{
        message: string;
        delivery_man: {
            email: string | null;
            password: string;
            f_name: string | null;
            l_name: string | null;
            phone: string;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            type: string;
            status: number;
            otp: string | null;
            fcm_token: string | null;
            order_count: number;
            store_id: bigint | null;
            active: number;
            aadhaar_number: string | null;
            aadhaar_image: string | null;
            pan_number: string | null;
            pan_image: string | null;
            auth_token: string | null;
            identity_number: string | null;
            identity_type: string | null;
            identity_image: string | null;
            earning: number;
            current_orders: number;
            application_status: string;
            assigned_order_count: number;
            vehicle_id: bigint | null;
        };
    }>;
    deleteDeliveryMan(id: string): Promise<{
        message: string;
    }>;
    private resolveCampaignImg;
    private resolveStoreLogo;
    private saveCampaignImage;
    private parseTimeToDate;
    private formatTimeFromDate;
    private formatDateOnly;
    private getSystemLanguages;
    private parseJsonField;
    private upsertTranslations;
    listBasicCampaigns(moduleId?: string, search?: string, page?: string, limit?: string): Promise<{
        total: number;
        page: number;
        limit: number;
        languages: string[];
        data: {
            image_full_url: string | null;
            start_date_str: string;
            end_date_str: string;
            start_time_str: string;
            end_time_str: string;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            module_id: bigint;
            admin_id: bigint | null;
            description: string | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        }[];
    }>;
    getBasicCampaign(id: string): Promise<{
        languages: string[];
        data: {
            image_full_url: string | null;
            start_date_str: string;
            end_date_str: string;
            start_time_str: string;
            end_time_str: string;
            translations: Record<string, {
                title?: string;
                description?: string;
            }>;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            module_id: bigint;
            admin_id: bigint | null;
            description: string | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
    }>;
    viewBasicCampaign(id: string, page?: string, limit?: string): Promise<{
        campaign: {
            image_full_url: string | null;
            start_date_str: string;
            end_date_str: string;
            start_time_str: string;
            end_time_str: string;
            is_running: boolean;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            module_id: bigint;
            admin_id: bigint | null;
            description: string | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
        total: number;
        page: number;
        limit: number;
        stores: {
            id: any;
            name: any;
            email: any;
            phone: any;
            logo_full_url: string | null;
            owner_name: string;
            campaign_status: string;
        }[];
        available_stores: {
            id: bigint;
            name: string;
        }[];
    }>;
    createBasicCampaign(body: any, file?: Express.Multer.File): Promise<{
        message: string;
        campaign: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            module_id: bigint;
            admin_id: bigint | null;
            description: string | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
    }>;
    updateBasicCampaign(id: string, body: any, file?: Express.Multer.File): Promise<{
        message: string;
        campaign: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            module_id: bigint;
            admin_id: bigint | null;
            description: string | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
    }>;
    toggleBasicCampaign(id: string, body: {
        status: number;
    }): Promise<{
        message: string;
        campaign: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            module_id: bigint;
            admin_id: bigint | null;
            description: string | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
    }>;
    deleteBasicCampaign(id: string): Promise<{
        message: string;
    }>;
    addStoreToCampaign(id: string, body: {
        store_id: string | number;
    }): Promise<{
        message: string;
    }>;
    confirmCampaignStore(id: string, storeId: string, body: {
        status: string;
    }): Promise<{
        message: string;
    }>;
    removeStoreFromCampaign(id: string, storeId: string): Promise<{
        message: string;
    }>;
    getItemCampaignFormOptions(moduleId?: string): Promise<{
        module: {
            id: bigint;
            module_name: string;
            module_type: string;
            show_stock: boolean;
            show_addon: boolean;
            show_veg: boolean;
            show_unit: boolean;
            show_nutrition_allergy: boolean;
            show_generic: boolean;
            show_food_variations: boolean;
        };
        languages: string[];
        stores: {
            id: bigint;
            name: string;
            zone_name: string;
            display_name: string;
        }[];
        categories: {
            id: bigint;
            name: string;
            parent_id: number;
            position: number;
        }[];
        sub_categories: {
            id: bigint;
            name: string;
            parent_id: number;
            position: number;
        }[];
        units: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            unit: string;
        }[];
        attributes: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
        }[];
        addons: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
            status: number;
            price: import("@prisma/client/runtime/library").Decimal;
            store_id: bigint;
        }[];
        nutritions: string[];
        allergies: string[];
        generic_names: string[];
    }>;
    listItemCampaigns(moduleId?: string, search?: string, page?: string, limit?: string): Promise<{
        total: number;
        page: number;
        limit: number;
        data: {
            price: number;
            discount: number;
            image_full_url: string | null;
            start_date_str: string;
            end_date_str: string;
            start_time_str: string;
            end_time_str: string;
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            slug: string | null;
            module_id: bigint;
            admin_id: bigint;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax: import("@prisma/client/runtime/library").Decimal;
            tax_type: string;
            discount_type: string;
            veg: number;
            store_id: bigint;
            stock: number | null;
            unit_id: bigint | null;
            food_variations: string | null;
            maximum_cart_quantity: number | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        }[];
    }>;
    getItemCampaign(id: string): Promise<{
        data: {
            price: number;
            tax: number;
            discount: number;
            image_full_url: string | null;
            start_date_str: string;
            end_date_str: string;
            start_time_str: string;
            end_time_str: string;
            parent_category_id: string;
            sub_category_id: string;
            add_ons_parsed: string[];
            attributes_parsed: string[];
            choice_options_parsed: any[];
            variations_parsed: any[];
            food_variations_parsed: any[];
            nutritions: string[];
            allergies: string[];
            generic_name: string;
            translations: Record<string, {
                title?: string;
                description?: string;
            }>;
            store: {
                logo_full_url: string | null;
                id: bigint;
                name: string;
                logo: string | null;
            } | null;
            module: {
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
            } | null;
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            slug: string | null;
            module_id: bigint;
            admin_id: bigint;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax_type: string;
            discount_type: string;
            veg: number;
            store_id: bigint;
            stock: number | null;
            unit_id: bigint | null;
            food_variations: string | null;
            maximum_cart_quantity: number | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
    }>;
    viewItemCampaign(id: string, page?: string, limit?: string): Promise<{
        campaign: {
            addons_list: {
                id: bigint;
                name: string | null;
                price: number;
            }[];
            discount_amount: number;
            tax_amount: number;
            price: number;
            tax: number;
            discount: number;
            image_full_url: string | null;
            start_date_str: string;
            end_date_str: string;
            start_time_str: string;
            end_time_str: string;
            parent_category_id: string;
            sub_category_id: string;
            add_ons_parsed: string[];
            attributes_parsed: string[];
            choice_options_parsed: any[];
            variations_parsed: any[];
            food_variations_parsed: any[];
            nutritions: string[];
            allergies: string[];
            generic_name: string;
            translations: Record<string, {
                title?: string;
                description?: string;
            }>;
            store: {
                logo_full_url: string | null;
                id: bigint;
                name: string;
                logo: string | null;
            } | null;
            module: {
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
            } | null;
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            slug: string | null;
            module_id: bigint;
            admin_id: bigint;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax_type: string;
            discount_type: string;
            veg: number;
            store_id: bigint;
            stock: number | null;
            unit_id: bigint | null;
            food_variations: string | null;
            maximum_cart_quantity: number | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
        total_orders: number;
        page: number;
        limit: number;
        orders: ({
            order_id: bigint;
            created_at: Date | null;
            user_id: bigint | null;
            customer_name: string | null;
            store_name: string;
            payment_status: string;
            order_amount: number;
            order_status: string;
        } | null)[];
    }>;
    private syncItemCampaignMetadata;
    createItemCampaign(body: any, file?: Express.Multer.File): Promise<{
        message: string;
        campaign: {
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            slug: string | null;
            module_id: bigint;
            price: import("@prisma/client/runtime/library").Decimal;
            admin_id: bigint;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax: import("@prisma/client/runtime/library").Decimal;
            tax_type: string;
            discount: import("@prisma/client/runtime/library").Decimal;
            discount_type: string;
            veg: number;
            store_id: bigint;
            stock: number | null;
            unit_id: bigint | null;
            food_variations: string | null;
            maximum_cart_quantity: number | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
    }>;
    updateItemCampaign(id: string, body: any, file?: Express.Multer.File): Promise<{
        message: string;
        campaign: {
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            slug: string | null;
            module_id: bigint;
            price: import("@prisma/client/runtime/library").Decimal;
            admin_id: bigint;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax: import("@prisma/client/runtime/library").Decimal;
            tax_type: string;
            discount: import("@prisma/client/runtime/library").Decimal;
            discount_type: string;
            veg: number;
            store_id: bigint;
            stock: number | null;
            unit_id: bigint | null;
            food_variations: string | null;
            maximum_cart_quantity: number | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
    }>;
    toggleItemCampaign(id: string, body: {
        status: number;
    }): Promise<{
        message: string;
        campaign: {
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            slug: string | null;
            module_id: bigint;
            price: import("@prisma/client/runtime/library").Decimal;
            admin_id: bigint;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax: import("@prisma/client/runtime/library").Decimal;
            tax_type: string;
            discount: import("@prisma/client/runtime/library").Decimal;
            discount_type: string;
            veg: number;
            store_id: bigint;
            stock: number | null;
            unit_id: bigint | null;
            food_variations: string | null;
            maximum_cart_quantity: number | null;
            title: string | null;
            start_date: Date | null;
            end_date: Date | null;
            start_time: Date | null;
            end_time: Date | null;
        };
    }>;
    deleteItemCampaign(id: string): Promise<{
        message: string;
    }>;
    listItemReviews(limit?: string): Promise<{
        total: number;
        data: {
            item_name: string;
            item_image: string | null;
            customer_name: string;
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
    toggleReviewStatus(id: string, body: {
        status: number;
    }): Promise<{
        message: string;
        review: {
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
        };
    }>;
    reportSummary(): Promise<{
        total_orders: number;
        total_transactions: number;
        total_expenses_count: number;
        gross_order_amount: number;
        store_earnings: number;
        admin_commission: number;
        delivery_charges: number;
        total_tax: number;
        total_expenses: number;
        total_withdrawals: number;
    }>;
    reportTransactions(limit?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint | null;
            status: string | null;
            module_id: bigint;
            vendor_id: bigint | null;
            tax: import("@prisma/client/runtime/library").Decimal;
            additional_charge: number;
            admin_commission: import("@prisma/client/runtime/library").Decimal;
            order_amount: import("@prisma/client/runtime/library").Decimal;
            delivery_man_id: bigint | null;
            delivery_charge: import("@prisma/client/runtime/library").Decimal;
            original_delivery_charge: import("@prisma/client/runtime/library").Decimal;
            dm_tips: number;
            extra_packaging_amount: number;
            ref_bonus_amount: number;
            order_id: bigint;
            store_amount: import("@prisma/client/runtime/library").Decimal;
            received_by: string;
            parcel_catgory_id: bigint | null;
            delivery_fee_comission: number;
            admin_expense: import("@prisma/client/runtime/library").Decimal | null;
            store_expense: number | null;
            discount_amount_by_store: number | null;
            commission_percentage: number | null;
            is_subscribed: number;
        }[];
    }>;
    reportExpenses(limit?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            user_id: bigint | null;
            amount: import("@prisma/client/runtime/library").Decimal;
            description: string | null;
            store_id: bigint | null;
            delivery_man_id: bigint | null;
            order_id: bigint | null;
            created_by: string | null;
            trip_id: bigint | null;
        }[];
    }>;
    getBusinessSettings(search?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            key: string;
            value: string | null;
        }[];
    }>;
    updateBusinessSetting(body: {
        key: string;
        value: string;
    }): Promise<{
        message: string;
        setting: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            key: string;
            value: string | null;
        };
    }>;
    bulkUpdateBusinessSettings(body: Record<string, any>): Promise<{
        message: string;
    }>;
    listConversations(search?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            peer_id: bigint;
            peer_name: string;
            peer_phone: string;
            peer_image: string | null;
            last_message: string;
            last_message_time: Date | null;
            unread: number;
        }[];
    }>;
    getConversationMessages(id: string): Promise<{
        total: number;
        data: {
            is_admin: boolean;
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
    }>;
    sendConversationMessage(id: string, message: string): Promise<{
        message: string;
        data?: undefined;
    } | {
        message: string;
        data: {
            is_admin: boolean;
            message: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            order_id: bigint | null;
            sender_id: bigint | null;
            conversation_id: bigint | null;
            file: string | null;
            is_seen: number;
        };
    }>;
    listAddons(search?: string, storeId?: string): Promise<{
        total: number;
        data: {
            price: number;
            store_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
            status: number;
            store_id: bigint;
        }[];
    }>;
    createAddon(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
            status: number;
            price: import("@prisma/client/runtime/library").Decimal;
            store_id: bigint;
        };
    }>;
    updateAddon(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
            status: number;
            price: import("@prisma/client/runtime/library").Decimal;
            store_id: bigint;
        };
    }>;
    toggleAddonStatus(id: string, b: {
        status: number;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
            status: number;
            price: import("@prisma/client/runtime/library").Decimal;
            store_id: bigint;
        };
    }>;
    deleteAddon(id: string): Promise<{
        message: string;
    }>;
    listCommonConditions(search?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            slug: string | null;
        }[];
    }>;
    createCommonCondition(b: {
        name: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            slug: string | null;
        };
    }>;
    updateCommonCondition(id: string, b: {
        name: string;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            slug: string | null;
        };
    }>;
    toggleCommonCondition(id: string, b: {
        status: number;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            slug: string | null;
        };
    }>;
    deleteCommonCondition(id: string): Promise<{
        message: string;
    }>;
    listParcelCategories(search?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            module_id: bigint;
            description: string;
            parcel_per_km_shipping_charge: number | null;
            parcel_minimum_shipping_charge: number | null;
            orders_count: number;
        }[];
    }>;
    createParcelCategory(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            module_id: bigint;
            description: string;
            parcel_per_km_shipping_charge: number | null;
            parcel_minimum_shipping_charge: number | null;
            orders_count: number;
        };
    }>;
    updateParcelCategory(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            module_id: bigint;
            description: string;
            parcel_per_km_shipping_charge: number | null;
            parcel_minimum_shipping_charge: number | null;
            orders_count: number;
        };
    }>;
    toggleParcelCategory(id: string, b: {
        status: number;
    }): Promise<{
        message: string;
        data: {
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
            module_id: bigint;
            description: string;
            parcel_per_km_shipping_charge: number | null;
            parcel_minimum_shipping_charge: number | null;
            orders_count: number;
        };
    }>;
    deleteParcelCategory(id: string): Promise<{
        message: string;
    }>;
    getParcelSettings(): Promise<{
        data: Record<string, string>;
    }>;
    saveParcelSettings(body: Record<string, any>): Promise<{
        message: string;
    }>;
    listItemApprovals(search?: string, filter?: string, moduleId?: string): Promise<{
        total: number;
        data: {
            price: number;
            store_name: string;
            category_name: string;
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
            status: number;
            slug: string | null;
            module_id: bigint;
            item_id: bigint | null;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax: import("@prisma/client/runtime/library").Decimal;
            tax_type: string;
            discount: import("@prisma/client/runtime/library").Decimal;
            discount_type: string;
            available_time_starts: Date | null;
            available_time_ends: Date | null;
            veg: number;
            store_id: bigint;
            stock: number | null;
            unit_id: bigint | null;
            images: string | null;
            food_variations: string | null;
            recommended: number;
            organic: number;
            maximum_cart_quantity: number | null;
            is_halal: number;
            brand_id: number;
            common_condition_id: bigint | null;
            is_prescription_required: number;
            note: string | null;
            tag_ids: string | null;
            basic: number;
            is_rejected: number;
            nutrition_ids: string | null;
            allergy_ids: string | null;
            generic_ids: string | null;
        }[];
    }>;
    approveTempItem(id: string): Promise<{
        message: string;
        item?: undefined;
    } | {
        message: string;
        item: {
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
            status: number;
            slug: string | null;
            order_count: number;
            module_id: bigint;
            price: import("@prisma/client/runtime/library").Decimal;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax: import("@prisma/client/runtime/library").Decimal;
            tax_type: string;
            discount: import("@prisma/client/runtime/library").Decimal;
            discount_type: string;
            available_time_starts: Date | null;
            available_time_ends: Date | null;
            veg: number;
            store_id: bigint;
            avg_rating: number;
            rating_count: number;
            rating: string | null;
            stock: number | null;
            unit_id: bigint | null;
            images: string | null;
            food_variations: string | null;
            recommended: number;
            organic: number;
            maximum_cart_quantity: number | null;
            is_approved: number;
            is_halal: number;
        };
    }>;
    denyTempItem(id: string, body: {
        note?: string;
    }): Promise<{
        message: string;
        data: {
            add_ons: string | null;
            attributes: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            name: string | null;
            status: number;
            slug: string | null;
            module_id: bigint;
            item_id: bigint | null;
            price: import("@prisma/client/runtime/library").Decimal;
            description: string | null;
            category_id: bigint | null;
            category_ids: string | null;
            variations: string | null;
            choice_options: string | null;
            tax: import("@prisma/client/runtime/library").Decimal;
            tax_type: string;
            discount: import("@prisma/client/runtime/library").Decimal;
            discount_type: string;
            available_time_starts: Date | null;
            available_time_ends: Date | null;
            veg: number;
            store_id: bigint;
            stock: number | null;
            unit_id: bigint | null;
            images: string | null;
            food_variations: string | null;
            recommended: number;
            organic: number;
            maximum_cart_quantity: number | null;
            is_halal: number;
            brand_id: number;
            common_condition_id: bigint | null;
            is_prescription_required: number;
            note: string | null;
            tag_ids: string | null;
            basic: number;
            is_rejected: number;
            nutrition_ids: string | null;
            allergy_ids: string | null;
            generic_ids: string | null;
        };
    }>;
    deleteTempItem(id: string): Promise<{
        message: string;
    }>;
}
