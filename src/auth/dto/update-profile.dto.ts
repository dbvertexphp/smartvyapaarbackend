// ravi added
// Laravel (SystemController settings_update) ke same fields aur rules: f_name, l_name, email, phone
// import { IsEmail, IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class UpdateProfileDto {
  // Laravel: 'f_name' => 'required'
  @IsNotEmpty({ message: 'First name is required!' })
  @IsString()
  f_name: string;

  // Laravel: 'l_name' => 'required'
  @IsNotEmpty({ message: 'Last name is required!' })
  @IsString()
  l_name: string;

  // Laravel: 'email' => 'required|unique:admins,email,<apni id>' (unique check service mein hai)
  @IsNotEmpty()
  @IsEmail()
  email: string;

  // Laravel: 'phone' => 'required|regex:/^([0-9\s\-\+\(\)]*)$/|min:10|unique:admins,phone,<apni id>'
  @IsNotEmpty()
  @Matches(/^([0-9\s\-+()]*)$/, { message: 'phone format is invalid' })
  @MinLength(10, { message: 'phone must be at least 10 characters' })
  phone: string;
}