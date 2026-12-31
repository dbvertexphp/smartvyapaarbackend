import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsEmpty,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const normalizeOptionalEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== ''
    ? value.trim().toLowerCase()
    : typeof value === 'string'
      ? undefined
      : value;

export class UpdateCustomerAddressDto {
  @IsOptional()
  @IsEmpty()
  id?: null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  address_type?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Please enter a valid phone number with country code',
  })
  contact_person_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  additional_address?: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(?:\.\d+)?$/)
  latitude?: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(?:\.\d+)?$/)
  longitude?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  zone_id?: number;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  zone_ids?: number[];

  @IsOptional()
  @IsEmpty()
  _method?: null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  contact_person_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  road?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  house?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  floor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  pincode?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  area_ids?: number[];

  @Transform(normalizeOptionalEmail)
  @IsOptional()
  @IsString()
  @IsEmail()
  @MaxLength(254)
  contact_person_email?: string;
}
