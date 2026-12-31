// ravi added
// Brand module - controller aur service register karta hai
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { BrandController } from './brand.controller';
import { BrandService } from './brand.service';

@Module({
  imports: [JwtModule.register({})], // AuthGuard ke liye
  controllers: [BrandController],
  providers: [BrandService],
})
export class BrandModule {}