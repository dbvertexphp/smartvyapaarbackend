import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

export class GuestRequestDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  fcm_token!: string;
}
