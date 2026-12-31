import { Transform } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

const toArray = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null) return value;
  return Array.isArray(value) ? value : [value];
};

export class UpdateBrandDto {
  @Transform(toArray)
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  name: string[];

  @Transform(toArray)
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  lang: string[];
}