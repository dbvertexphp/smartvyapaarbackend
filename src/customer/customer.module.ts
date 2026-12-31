import { Module } from '@nestjs/common';
import { UserAuthModule } from '../user/auth/V1/user-auth.module';
import { CustomerController } from './customer.controller';
import { CustomerService } from './customer.service';

@Module({
  imports: [UserAuthModule],
  controllers: [CustomerController],
  providers: [CustomerService],
})
export class CustomerModule {}
