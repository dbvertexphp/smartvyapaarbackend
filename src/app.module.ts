import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AdminModule } from './admin/admin.module';
import { AdminSeedService } from './admin/admin-seed.service';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { BrandModule } from './admin/brand/brand.module';
import { UserAuthModule } from './user/auth/V1/user-auth.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { CustomerModule } from './customer/customer.module';
import { ApiV1Module } from './api/v1/api-v1.module';
import { AdminPanelModule } from './admin/panel/admin-panel.module';
import { VendorModule } from './vendor/vendor.module';
import { DeliveryManModule } from './delivery-man/delivery-man.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PrismaModule,
    AuthModule,
    AdminModule,
    BrandModule,
    UserAuthModule,
    NewsletterModule,
    CustomerModule,
    ApiV1Module,
    AdminPanelModule,
    VendorModule,
    DeliveryManModule,
  ],
  controllers: [AppController],
  providers: [AppService, AdminSeedService],
})
export class AppModule {}
