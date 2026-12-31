import { PrismaService } from '../../prisma/prisma.service';
export declare class AdminTransactionsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    disbursements(createdFor?: string, status?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            description: string | null;
            title: string;
            total_amount: number;
            created_for: string;
        }[];
    }>;
    accountTransactions(search?: string): Promise<{
        total: number;
        stores: {
            id: bigint;
            name: string;
        }[];
        delivery_men: {
            f_name: string | null;
            l_name: string | null;
            id: bigint;
        }[];
        data: {
            amount: number;
            from_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            method: string;
            created_by: string;
            from_type: string;
            from_id: bigint;
            current_balance: import("@prisma/client/runtime/library").Decimal;
            ref: string | null;
        }[];
    }>;
    createAccountTxn(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            method: string;
            amount: import("@prisma/client/runtime/library").Decimal;
            created_by: string;
            from_type: string;
            from_id: bigint;
            current_balance: import("@prisma/client/runtime/library").Decimal;
            ref: string | null;
        };
    }>;
    provideDmEarnings(search?: string): Promise<{
        total: number;
        delivery_men: {
            f_name: string | null;
            l_name: string | null;
            id: bigint;
        }[];
        data: {
            amount: number;
            dm_name: string;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            method: string | null;
            delivery_man_id: bigint;
            ref: string | null;
        }[];
    }>;
    createProvideDmEarning(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            method: string | null;
            amount: import("@prisma/client/runtime/library").Decimal;
            delivery_man_id: bigint;
            ref: string | null;
        };
    }>;
    withdrawMethods(search?: string): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            is_active: number;
            method_name: string;
            method_fields: string;
            is_default: number;
        }[];
    }>;
    createWithdrawMethod(b: any): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            is_active: number;
            method_name: string;
            method_fields: string;
            is_default: number;
        };
    }>;
    toggleWithdrawMethod(id: string, isActive: number): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            is_active: number;
            method_name: string;
            method_fields: string;
            is_default: number;
        };
    }>;
    deleteWithdrawMethod(id: string): Promise<{
        message: string;
    }>;
    dayWiseReport(moduleId?: string, zoneId?: string, storeId?: string, search?: string): Promise<{
        total: number;
        summary: {
            completed: number;
            refunded: number;
            admin_earning: number;
            store_earning: number;
            dm_earning: number;
        };
        modules: {
            id: bigint;
            module_name: string;
        }[];
        zones: {
            id: bigint;
            name: string;
        }[];
        stores: {
            id: bigint;
            name: string;
            vendor_id: bigint;
        }[];
        data: {
            id: bigint;
            order_id: bigint;
            store_id: bigint | null;
            store_name: string;
            customer_name: string;
            total_item_amount: number;
            item_discount: number;
            coupon_discount: number;
            referral_discount: number;
            discounted_amount: number;
            tax: number;
            delivery_charge: number;
            order_amount: number;
            admin_discount: number;
            store_discount: number;
            admin_commission: number;
            additional_charge: number;
            extra_packaging: number;
            created_at: Date | null;
        }[];
    }>;
    itemWiseReport(moduleId?: string, storeId?: string, categoryId?: string, search?: string): Promise<{
        total: number;
        modules: {
            id: bigint;
            module_name: string;
        }[];
        zones: {
            id: bigint;
            name: string;
        }[];
        stores: {
            id: bigint;
            name: string;
        }[];
        categories: {
            id: bigint;
            name: string;
        }[];
        data: {
            id: bigint;
            name: string | null;
            image: string | null;
            module_name: string;
            store_name: string;
            stock: number;
            sell_count: number;
            mrp: number;
            total_amount_sold: number;
            total_discount_given: number;
            avg_sale_value: number;
            avg_rating: number;
            rating_count: number;
        }[];
    }>;
    storeWiseReport(search?: string): Promise<{
        total: number;
        kpis: {
            registered_stores: number;
            total_orders: number;
            canceled: number;
            incomplete: number;
            completed: number;
            new_items: number;
            avg_order_value: number;
        };
        payment_stats: {
            total: number;
            cash: number;
            digital: number;
            wallet: number;
        };
        yearly_chart: {
            labels: string[];
            values: number[];
        };
        data: {
            id: bigint;
            name: string;
            total_order: number;
            total_delivered: number;
            total_amount: number;
            completion_rate: number;
            ongoing_rate: number;
            cancelation_rate: number;
            refund_request: number;
        }[];
    }>;
    expenseReport(search?: string, type?: string): Promise<{
        total: number;
        modules: {
            id: bigint;
            module_name: string;
        }[];
        zones: {
            id: bigint;
            name: string;
        }[];
        stores: {
            id: bigint;
            name: string;
        }[];
        customers: {
            f_name: string | null;
            l_name: string | null;
            id: bigint;
        }[];
        data: {
            amount: number;
            customer_name: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            user_id: bigint | null;
            description: string | null;
            store_id: bigint | null;
            delivery_man_id: bigint | null;
            order_id: bigint | null;
            created_by: string | null;
            trip_id: bigint | null;
        }[];
    }>;
    disbursementReport(tab?: string): Promise<{
        total: number;
        summary: {
            pending: number;
            completed: number;
            canceled: number;
        };
        zones: {
            id: bigint;
            name: string;
        }[];
        modules: {
            id: bigint;
            module_name: string;
        }[];
        stores: {
            id: bigint;
            name: string;
        }[];
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            description: string | null;
            title: string;
            total_amount: number;
            created_for: string;
        }[];
    }>;
    orderReport(moduleId?: string, zoneId?: string, storeId?: string, search?: string): Promise<{
        total: number;
        summary: {
            total: number;
            in_progress: number;
            on_the_way: number;
            delivered: number;
            failed: number;
            refunded: number;
            canceled: number;
        };
        modules: {
            id: bigint;
            module_name: string;
        }[];
        zones: {
            id: bigint;
            name: string;
        }[];
        stores: {
            id: bigint;
            name: string;
        }[];
        customers: {
            f_name: string | null;
            l_name: string | null;
            id: bigint;
        }[];
        data: {
            id: bigint;
            store_name: string;
            customer_name: string;
            total_item_amount: number;
            payment_status: string;
            item_discount: number;
            coupon_discount: number;
            referral_discount: number;
            discounted_amount: number;
            tax: number;
            delivery_charge: number;
            additional_charge: number;
            extra_packaging: number;
            order_status: string;
        }[];
    }>;
}
