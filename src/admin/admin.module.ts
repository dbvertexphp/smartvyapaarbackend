// ravi added
// Admin ke routes ka module, AuthModule import kiya taaki AuthService aur AuthGuard mil sake
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [AuthModule],
  controllers: [AdminController],
})
export class AdminModule {}