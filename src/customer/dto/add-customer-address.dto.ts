import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsEmpty,
  IsInt,
  IsNotEmpty,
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

export class AddCustomerAddressDto {
  @IsOptional()
  @IsEmpty()
  id?: null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  address_type!: string;

  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Please enter a valid phone number with country code',
  })
  contact_person_number!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  address!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  additional_address?: string;

  @IsString()
  @Matches(/^-?\d+(?:\.\d+)?$/)
  latitude!: string;

  @IsString()
  @Matches(/^-?\d+(?:\.\d+)?$/)
  longitude!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  zone_id!: number;

  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  zone_ids!: number[];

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

  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  area_ids!: number[];

  @Transform(normalizeOptionalEmail)
  @IsOptional()
  @IsString()
  @IsEmail()
  @MaxLength(254)
  contact_person_email?: string;
}
