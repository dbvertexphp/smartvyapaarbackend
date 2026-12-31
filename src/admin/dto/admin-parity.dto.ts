import { IsArray, IsBoolean, IsIn, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateCancelReasonDto {
  @IsString()
  reason!: string;

  @IsString()
  @IsIn(['admin', 'customer', 'store', 'deliveryman'])
  user_type!: string;
}

export class UpdateCancelReasonDto {
  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  @IsIn(['admin', 'customer', 'store', 'deliveryman'])
  user_type?: string;
}

export class AddLanguageDto {
  @IsString()
  code!: string;

  @IsOptional()
  @IsString()
  direction?: 'ltr' | 'rtl';
}

export class UpdateSmsConfigDto {
  @IsString()
  gateway!: string;

  @IsNumber()
  status!: number;

  @IsOptional()
  values?: Record<string, any>;
}

export class UpdateExternalConfigDto {
  @IsOptional()
  @IsString()
  activation_mode?: string;

  @IsOptional()
  @IsString()
  drivemond_business_name?: string;

  @IsOptional()
  @IsString()
  drivemond_base_url?: string;

  @IsOptional()
  @IsString()
  drivemond_token?: string;

  @IsOptional()
  @IsString()
  system_self_token?: string;
}

export class CreateParcelInstructionDto {
  @IsString()
  instruction!: string;
}

export class WithdrawDecisionDto {
  @IsNumber()
  @IsIn([1, 2])
  approved!: number; // 1 = approved, 2 = denied

  @IsOptional()
  @IsString()
  transaction_note?: string;
}

export class CleanDatabaseDto {
  @IsArray()
  @IsString({ each: true })
  tables!: string[];
}

export class CreateAutomatedMessageDto {
  @IsString()
  message!: string;
}

export class ToggleStatusDto {
  @IsNumber()
  status!: number;
}

export class ToggleBoolDto {
  @IsBoolean()
  active!: boolean;
}
