import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../prisma/prisma.module';
import { VendorController } from './vendor.controller';

@Module({
  imports: [PrismaModule, JwtModule.register({})],
  controllers: [VendorController],
})
export class VendorModule {}
