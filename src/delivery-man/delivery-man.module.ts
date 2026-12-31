import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../prisma/prisma.module';
import { DeliveryManController } from './delivery-man.controller';

@Module({
  imports: [PrismaModule, JwtModule.register({})],
  controllers: [DeliveryManController],
})
export class DeliveryManModule {}
