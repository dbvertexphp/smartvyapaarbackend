import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';

import { UserAuthService } from './user-auth.service';
import { UserLoginDto } from './dto/user-login.dto';
import { VerifyPhoneDto } from './dto/verify-phone.dto';
import { UserSignUpDto } from './dto/user-sign-up.dto';
import { GuestRequestDto } from './dto/guest-request.dto';

@Controller('v1/auth')
export class UserAuthController {
  constructor(private readonly userAuthService: UserAuthService) {}

  @Post('guest/request')
  guestRequest(@Body() dto: GuestRequestDto) {
    return this.userAuthService.guestRequest(dto);
  }

  @Post('sign-up')
  signUp(@Body() dto: UserSignUpDto) {
    return this.userAuthService.signUp(dto);
  }

  @Post('update-info')
  updateInfo(@Body() body: any, @Req() request: Request) {
    return this.userAuthService.updateInfo(body, request);
  }

  // OTP send aur Manual Login API
  @Post('login')
  login(@Body() dto: UserLoginDto) {
    return this.userAuthService.login(dto);
  }

  // Phone OTP verification API
  @Post('verify-phone')
  verifyPhone(@Body() dto: VerifyPhoneDto) {
    return this.userAuthService.verifyPhone(dto);
  }
}
