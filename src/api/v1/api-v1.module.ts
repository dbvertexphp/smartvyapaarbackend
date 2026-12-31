import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { UserAuthModule } from '../../user/auth/V1/user-auth.module';
import { AuthExtraV1Controller } from './auth/auth-extra-v1.controller';
import { ConfigV1Controller } from './config/config-v1.controller';
import { CustomerExtraV1Controller } from './customer/customer-extra-v1.controller';
import { CatalogV1Controller } from './catalog/catalog-v1.controller';
import { ItemV1Controller } from './item/item-v1.controller';
import { StoreV1Controller } from './store/store-v1.controller';
import { CartV1Controller } from './cart/cart-v1.controller';
import { OrderV1Controller } from './order/order-v1.controller';

@Module({
  imports: [PrismaModule, UserAuthModule],
  controllers: [
    AuthExtraV1Controller,
    ConfigV1Controller,
    CustomerExtraV1Controller,
    CatalogV1Controller,
    ItemV1Controller,
    StoreV1Controller,
    CartV1Controller,
    OrderV1Controller,
  ],
})
export class ApiV1Module {}
