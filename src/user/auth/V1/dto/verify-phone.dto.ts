
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';

const normalizePhone = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;

  const phone = value.trim();
  return /^\d{10}$/.test(phone) ? `+91${phone}` : phone;
};

export class VerifyPhoneDto {
  // User ka phone number
  @Transform(normalizePhone)
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+[1-9]\d{7,14}$/, {
    message: 'Please enter a valid phone number with country code',
  })
  phone!: string;

  // Verification type optional (Laravel verify_phone_or_email only requires phone, otp, login_type)
  @IsOptional()
  @IsIn(['phone', 'email'])
  verification_type?: string;

  // Postman mein number ya string dono accept honge
  @Transform(({ value }) =>
    value === undefined || value === null ? value : String(value),
  )
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/, {
    message: 'OTP must be exactly 6 digits',
  })
  otp!: string;

  // Login type otp hi hona chahiye
  @IsString()
  @IsIn(['otp'])
  login_type!: string;

  // Guest ID number ya string dono accept honge
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === null ? value : String(value),
  )
  @IsString()
  guest_id?: string;
}
