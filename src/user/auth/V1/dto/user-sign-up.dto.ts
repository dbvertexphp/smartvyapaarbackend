import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const trimOptionalString = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === ''
    ? undefined
    : typeof value === 'string'
      ? value.trim()
      : value;

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class UserSignUpDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  f_name!: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  l_name!: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Please enter a valid phone number with country code',
  })
  phone!: string;

  @Transform(normalizeEmail)
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  ref_code?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  cm_firebase_token?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  guest_id?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  name?: string;
}
