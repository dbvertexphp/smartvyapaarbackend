export declare class CreateCancelReasonDto {
    reason: string;
    user_type: string;
}
export declare class UpdateCancelReasonDto {
    reason?: string;
    user_type?: string;
}
export declare class AddLanguageDto {
    code: string;
    direction?: 'ltr' | 'rtl';
}
export declare class UpdateSmsConfigDto {
    gateway: string;
    status: number;
    values?: Record<string, any>;
}
export declare class UpdateExternalConfigDto {
    activation_mode?: string;
    drivemond_business_name?: string;
    drivemond_base_url?: string;
    drivemond_token?: string;
    system_self_token?: string;
}
export declare class CreateParcelInstructionDto {
    instruction: string;
}
export declare class WithdrawDecisionDto {
    approved: number;
    transaction_note?: string;
}
export declare class CleanDatabaseDto {
    tables: string[];
}
export declare class CreateAutomatedMessageDto {
    message: string;
}
export declare class ToggleStatusDto {
    status: number;
}
export declare class ToggleBoolDto {
    active: boolean;
}
