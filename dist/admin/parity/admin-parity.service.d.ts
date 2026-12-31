import { PrismaService } from '../../prisma/prisma.service';
import { AddLanguageDto, CreateAutomatedMessageDto, CreateCancelReasonDto, CreateParcelInstructionDto, UpdateCancelReasonDto, UpdateExternalConfigDto, UpdateSmsConfigDto, WithdrawDecisionDto } from '../dto/admin-parity.dto';
export declare class AdminParityService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    listCancelReasons(userType?: string): Promise<{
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
    createCancelReason(dto: CreateCancelReasonDto): Promise<{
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
    updateCancelReason(id: string, dto: UpdateCancelReasonDto): Promise<{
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
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            user_type: string;
            reason: string;
        };
    }>;
    deleteCancelReason(id: string): Promise<{
        message: string;
    }>;
    private getSystemLanguagesArray;
    private saveSystemLanguagesArray;
    listLanguages(): Promise<{
        total: number;
        data: any[];
    }>;
    addLanguage(dto: AddLanguageDto): Promise<{
        message: string;
        data: any[];
    }>;
    toggleLanguageStatus(code: string, status: number): Promise<{
        message: string;
        data: any[];
    }>;
    setDefaultLanguage(code: string): Promise<{
        message: string;
        data: any[];
    }>;
    deleteLanguage(code: string): Promise<{
        message: string;
        data: any[];
    }>;
    listSmsConfigs(): Promise<{
        total: number;
        data: {
            gateway: string;
            is_active: number;
            mode: string;
            values: any;
        }[];
    }>;
    updateSmsConfig(dto: UpdateSmsConfigDto): Promise<{
        message: string;
    }>;
    getExternalConfig(): Promise<{
        data: Record<string, string>;
    }>;
    saveExternalConfig(dto: UpdateExternalConfigDto): Promise<{
        message: string;
    }>;
    listParcelOrders(status?: string, search?: string, zoneId?: string, page?: number, limit?: number): Promise<{
        total: number;
        page: number;
        limit: number;
        data: {
            order_amount: number;
            customer_name: string;
            customer_phone: string;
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
    listParcelInstructions(): Promise<{
        total: number;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            instruction: string;
        }[];
    }>;
    createParcelInstruction(dto: CreateParcelInstructionDto): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            instruction: string;
        };
    }>;
    toggleParcelInstruction(id: string, status: number): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
            instruction: string;
        };
    }>;
    deleteParcelInstruction(id: string): Promise<{
        message: string;
    }>;
    generateStoreDisbursement(): Promise<{
        message: string;
        created: boolean;
        disbursement?: undefined;
    } | {
        message: string;
        created: boolean;
        disbursement: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            description: string | null;
            title: string;
            total_amount: number;
            created_for: string;
        };
    }>;
    generateDmDisbursement(): Promise<{
        message: string;
        created: boolean;
        disbursement?: undefined;
    } | {
        message: string;
        created: boolean;
        disbursement: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            description: string | null;
            title: string;
            total_amount: number;
            created_for: string;
        };
    }>;
    updateDisbursementStatus(id: string, status: string): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: string;
            description: string | null;
            title: string;
            total_amount: number;
            created_for: string;
        };
    }>;
    decideWithdrawRequest(id: string, dto: WithdrawDecisionDto): Promise<{
        message: string;
        data: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            type: string;
            admin_id: bigint | null;
            vendor_id: bigint | null;
            amount: import("@prisma/client/runtime/library").Decimal;
            delivery_man_id: bigint | null;
            approved: number;
            withdrawal_method_id: bigint | null;
            transaction_note: string | null;
            withdrawal_method_fields: string | null;
        };
    }>;
    listAutomatedMessages(): Promise<{
        total: number;
        data: {
            message: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
        }[];
    }>;
    createAutomatedMessage(dto: CreateAutomatedMessageDto): Promise<{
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
        data: {
            message: string | null;
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            status: number;
        };
    }>;
    deleteAutomatedMessage(id: string): Promise<{
        message: string;
    }>;
    getCleanableTables(): Promise<{
        total: number;
        data: {
            table: string;
            rows: number;
        }[];
    }>;
    cleanSelectedTables(tables: string[]): Promise<{
        message: string;
        cleaned: string[];
    }>;
}
