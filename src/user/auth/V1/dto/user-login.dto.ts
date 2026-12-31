import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';

const normalizePhone = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;

  const phone = value.trim();
  return /^\d{10}$/.test(phone) ? `+91${phone}` : phone;
};

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class UserLoginDto {
  @Transform(normalizePhone)
  @ValidateIf(
    (dto: UserLoginDto) =>
      dto.login_type?.trim().toLowerCase() === 'otp' || dto.phone !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+?[1-9]\d{7,14}$/, {
    message: 'Please enter a valid phone number with country code',
  })
  phone?: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @IsIn(['otp', 'password', 'manual'])
  login_type!: string;

  @IsOptional()
  @IsString()
  field_type?: string;

  @IsOptional()
  @IsString()
  email_or_phone?: string;

  @IsOptional()
  @IsString()
  country_code?: string;

  @IsOptional()
  @IsString()
  verified?: string;

  @Transform(normalizeEmail)
  @ValidateIf((dto: UserLoginDto) => dto.email !== undefined)
  @IsEmail()
  email?: string;

  @ValidateIf(
    (dto: UserLoginDto) =>
      dto.login_type?.trim().toLowerCase() === 'password' ||
      dto.login_type?.trim().toLowerCase() === 'manual',
  )
  @IsString()
  @IsNotEmpty()
  password?: string;

  @IsOptional()
  @IsString()
  guest_id?: string;

  @ValidateIf(
    (dto: UserLoginDto) =>
      dto.login_type?.trim().toLowerCase() === 'otp' &&
      dto.otp !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/, {
    message: 'OTP must be exactly 6 digits',
  })
  otp?: string;
}
