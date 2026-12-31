import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('login-urls')
  loginUrls() {
    return this.authService.getLoginUrls();
  }

  @Get('profile')
  @UseGuards(AuthGuard)
  profile(@Req() request: any) {
    return this.authService.getProfile(request.admin.sub);
  }
}
