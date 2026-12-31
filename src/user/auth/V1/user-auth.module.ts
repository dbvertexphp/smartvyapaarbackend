import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { UserAuthController } from './user-auth.controller';
import { UserAuthService } from './user-auth.service';
import { UserAccessTokenService } from './token/user-access-token.service';
import { UserAuthGuard } from './user-auth.guard';

@Module({
  imports: [JwtModule.register({})],
  controllers: [UserAuthController],
  providers: [UserAuthService, UserAccessTokenService, UserAuthGuard],
  exports: [UserAuthGuard, UserAccessTokenService],
})
export class UserAuthModule {}
