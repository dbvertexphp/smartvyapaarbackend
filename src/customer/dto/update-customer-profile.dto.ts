import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const trimOptionalString = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === ''
    ? undefined
    : typeof value === 'string'
      ? value.trim()
      : value;

const normalizeOptionalEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class UpdateCustomerProfileDto {
  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @Transform(normalizeOptionalEmail)
  @IsOptional()
  @IsString()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Please enter a valid phone number with country code',
  })
  phone?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be exactly 6 digits' })
  otp?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  button_type?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  session_info?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  verification_on?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  verification_medium?: string;
}
