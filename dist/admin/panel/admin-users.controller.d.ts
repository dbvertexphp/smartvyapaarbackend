import { PrismaService } from '../../prisma/prisma.service';
export declare class AdminUsersController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    cashbackList(search?: string): Promise<{
        total: number;
        data: {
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
        }[];
    }>;
    createCashback(b: any): Promise<{
        message: string;
        data: {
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
        };
    }>;
    updateCashback(id: string, b: any): Promise<{
        message: string;
        data: {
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
        };
    }>;
    toggleCashback(id: string, status: number): Promise<{
        message: string;
        data: {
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
        };
    }>;
    deleteCashback(id: string): Promise<{
        message: string;
    }>;
    vehiclesList(search?: string): Promise<{
        total: number;
        data: {
            total_deliveryman: number;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            status: number;
            starting_coverage_area: number;
            maximum_coverage_area: number;
            extra_charges: number;
        }[];
    }>;
    createVehicle(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            status: number;
            starting_coverage_area: number;
            maximum_coverage_area: number;
            extra_charges: number;
        };
    }>;
    updateVehicle(id: string, b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            status: number;
            starting_coverage_area: number;
            maximum_coverage_area: number;
            extra_charges: number;
        };
    }>;
    toggleVehicle(id: string, status: number): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            status: number;
            starting_coverage_area: number;
            maximum_coverage_area: number;
            extra_charges: number;
        };
    }>;
    deleteVehicle(id: string): Promise<{
        message: string;
    }>;
    newDeliveryMen(tab?: string, zoneId?: string, search?: string): Promise<{
        total: number;
        zones: {
            id: bigint;
            name: string;
        }[];
        data: {
            zone_name: string;
            job_type: string;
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
        }[];
    }>;
    updateDmApplication(id: string, status: string): Promise<{
        message: string;
        data: {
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
    previewDeliveryMan(id: string): Promise<{
        data: {
            zone_name: string;
            avg_rating: number;
            orders: {
                order_amount: number;
                id: bigint;
                created_at: Date | null;
                payment_status: string;
                order_status: string;
            }[];
            reviews: {
                id: bigint;
                created_at: Date | null;
                updated_at: Date | null;
                status: number | null;
                user_id: bigint;
                rating: number;
                comment: string | null;
                delivery_man_id: bigint;
                order_id: bigint;
                attachment: string | null;
            }[];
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
    updateDeliveryMan(id: string, b: any): Promise<{
        message: string;
        data: {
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
    viewCustomer(id: string): Promise<{
        data: {
            wallet_balance: number;
            loyalty_point: number;
            total_spent: number;
            orders: {
                order_amount: number;
                id: bigint;
                created_at: Date | null;
                payment_status: string;
                order_status: string;
            }[];
            email: string | null;
            f_name: string | null;
            l_name: string | null;
            phone: string | null;
            id: bigint;
            image: string | null;
            created_at: Date | null;
            status: number;
            order_count: number;
        };
    }>;
    deliveryManList(type?: string, jobType?: string, zoneId?: string, search?: string): Promise<{
        total: number;
        zones: {
            id: bigint;
            name: string;
        }[];
        data: {
            zone_name: string;
            avg_rating: number;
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
        }[];
    }>;
    storeDeliveryMan(b: any, files?: {
        image?: Express.Multer.File[];
        identity_image?: Express.Multer.File[];
    }): Promise<{
        message: string;
        data: {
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
    dmReviews(dmId?: string, sort?: string, search?: string): Promise<{
        total: number;
        delivery_men: {
            f_name: string | null;
            l_name: string | null;
            id: bigint;
        }[];
        data: {
            dm_name: string;
            customer_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number | null;
            user_id: bigint;
            rating: number;
            comment: string | null;
            delivery_man_id: bigint;
            order_id: bigint;
            attachment: string | null;
        }[];
    }>;
    customersList(search?: string, status?: string, sortBy?: string, limitStr?: string): Promise<{
        total: number;
        data: {
            pincodes: number[];
            total_orders: number;
            total_order_amount: number;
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
        }[];
    }>;
    toggleCustomer(id: string, status: number): Promise<{
        message: string;
        data: {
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
    walletReport(type?: string, customerId?: string, search?: string): Promise<{
        total: number;
        summary: {
            debit: number;
            credit: number;
            fund_by_admin: number;
            order_refund: number;
            loyalty_point: number;
            order_place: number;
        };
        customers: {
            f_name: string | null;
            l_name: string | null;
            phone: string | null;
            id: bigint;
        }[];
        data: {
            credit: number;
            debit: number;
            admin_bonus: number;
            balance: number;
            customer_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            user_id: bigint | null;
            transaction_id: string;
            transaction_type: string | null;
            reference: string | null;
        }[];
    }>;
    addWalletFund(b: any): Promise<{
        message: string;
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
        };
    }>;
    walletBonusList(search?: string): Promise<{
        total: number;
        data: {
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
        }[];
    }>;
    createWalletBonus(b: any): Promise<{
        message: string;
        data: {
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
        };
    }>;
    toggleWalletBonus(id: string, status: number): Promise<{
        message: string;
        data: {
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
        };
    }>;
    deleteWalletBonus(id: string): Promise<{
        message: string;
    }>;
    loyaltyReport(type?: string, customerId?: string): Promise<{
        total: number;
        summary: {
            points_earned: number;
            points_converted: number;
            current_points: number;
        };
        customers: {
            f_name: string | null;
            l_name: string | null;
            id: bigint;
        }[];
        data: {
            credit: number;
            debit: number;
            balance: number;
            customer_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            user_id: bigint | null;
            transaction_id: string;
            transaction_type: string | null;
            reference: string | null;
        }[];
    }>;
    subscribedList(search?: string, sortBy?: string, limitStr?: string): Promise<{
        total: number;
        data: {
            email: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
        }[];
    }>;
    contactList(search?: string): Promise<{
        total: number;
        data: {
            email: string;
            message: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            reply: string | null;
            subject: string;
            seen: number;
            feedback: string;
        }[];
    }>;
    markContactSeen(id: string): Promise<{
        message: string;
        data: {
            email: string;
            message: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            reply: string | null;
            subject: string;
            seen: number;
            feedback: string;
        };
    }>;
    deleteContact(id: string): Promise<{
        message: string;
    }>;
    rolesList(search?: string): Promise<{
        total: number;
        data: {
            modules: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
        }[];
    }>;
    createRole(b: any): Promise<{
        message: string;
        data: {
            modules: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
        };
    }>;
    getRole(id: string): Promise<{
        data: {
            modules: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
        };
    }>;
    updateRole(id: string, b: any): Promise<{
        message: string;
        data: {
            modules: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
        };
    }>;
    deleteRole(id: string): Promise<{
        message: string;
    }>;
    employeeList(search?: string): Promise<{
        total: number;
        roles: {
            modules: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            name: string;
            status: number;
        }[];
        zones: {
            id: bigint;
            name: string;
        }[];
        data: {
            role_name: string;
            email: string;
            password: string;
            f_name: string | null;
            l_name: string | null;
            phone: string | null;
            id: bigint;
            image: string | null;
            remember_token: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            role_id: bigint;
            zone_id: bigint | null;
            is_logged_in: number;
        }[];
    }>;
    storeEmployee(b: any, files?: {
        image?: Express.Multer.File[];
    }): Promise<{
        message: string;
        data: {
            email: string;
            password: string;
            f_name: string | null;
            l_name: string | null;
            phone: string | null;
            id: bigint;
            image: string | null;
            remember_token: string | null;
            created_at: Date | null;
            updated_at: Date | null;
            role_id: bigint;
            zone_id: bigint | null;
            is_logged_in: number;
        };
    }>;
    deleteEmployee(id: string): Promise<{
        message: string;
    }>;
}
