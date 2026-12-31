// ravi added
// Brand add ki body (name[] aur lang[]) validate karne ke liye DTO
import { Transform } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsString, MaxLength } from 'class-validator';

// Ek value ko bhi array bana deta hai
const toArray = ({ value }: { value: unknown }) =>
  value === undefined ? value : Array.isArray(value) ? value : [value];

export class AddBrandDto {
  // name[0] = Default naam, name[1] = English naam
  @Transform(toArray)
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  name: string[];

  // lang[0] = 'default', lang[1] = 'en'
  @Transform(toArray)
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  lang: string[];
}