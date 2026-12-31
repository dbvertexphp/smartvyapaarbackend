import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';

const trimOptionalString = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === ''
    ? undefined
    : typeof value === 'string'
      ? value.trim()
      : value;

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === ''
    ? undefined
    : typeof value === 'string'
      ? value.trim().toLowerCase()
      : value;

export class UpdateUserInfoDto {
  @IsString()
  @IsIn(['otp'])
  login_type!: string;

  @Transform(trimOptionalString)
  @IsString()
  @IsNotEmpty()
  name!: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  ref_code?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Please enter a valid phone number with country code',
  })
  phone?: string;

  @Transform(normalizeEmail)
  @IsOptional()
  @IsEmail()
  email?: string;
}
