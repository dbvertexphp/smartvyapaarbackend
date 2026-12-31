import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { imageMulterOptions } from '../common/multer/multer.config';
import { UserAuthGuard } from '../user/auth/V1/user-auth.guard';
import type { UserAccessTokenPayload } from '../user/auth/V1/token/user-access-token.service';
import { CustomerService } from './customer.service';
import { AddCustomerAddressDto } from './dto/add-customer-address.dto';
import { UpdateCustomerAddressDto } from './dto/update-customer-address.dto';
import { UpdateCustomerProfileDto } from './dto/update-customer-profile.dto';

@Controller('v1/customer')
export class CustomerController {
  constructor(private readonly customerService: CustomerService) {}

  @Get('info')
  @UseGuards(UserAuthGuard)
  info(
    @Req() request: Request & { user: UserAccessTokenPayload },
    @Headers('x-localization') lang?: string,
  ) {
    return this.customerService.getInfo(request.user.sub, lang);
  }

  @Post('update-profile')
  @UseGuards(UserAuthGuard)
  @UseInterceptors(FileInterceptor('image', imageMulterOptions))
  updateProfile(
    @Body() dto: UpdateCustomerProfileDto,
    @UploadedFile() image: Express.Multer.File | undefined,
    @Req() request: Request & { user: UserAccessTokenPayload },
  ) {
    return this.customerService.updateProfile(request.user.sub, dto, image);
  }

  @Post('address/add')
  @UseGuards(UserAuthGuard)
  addAddress(
    @Body() dto: AddCustomerAddressDto,
    @Req() request: Request & { user: UserAccessTokenPayload },
  ) {
    return this.customerService.addAddress(request.user.sub, dto);
  }

  @Put('address/update/:address_id')
  @UseGuards(UserAuthGuard)
  updateAddress(
    @Param('address_id', ParseIntPipe) addressId: number,
    @Body() dto: UpdateCustomerAddressDto,
    @Req() request: Request & { user: UserAccessTokenPayload },
  ) {
    return this.customerService.updateAddress(request.user.sub, addressId, dto);
  }

  @Delete('address/delete')
  @UseGuards(UserAuthGuard)
  deleteAddress(
    @Query('address_id', ParseIntPipe) addressId: number,
    @Req() request: Request & { user: UserAccessTokenPayload },
  ) {
    return this.customerService.deleteAddress(request.user.sub, addressId);
  }

  @Get('address/list')
  @UseGuards(UserAuthGuard)
  getAddressList(
    @Req() request: Request & { user: UserAccessTokenPayload },
    @Query('limit') limit = '10',
    @Query('offset') offset = '1',
  ) {
    return this.customerService.getAddressList(request.user.sub, limit, offset);
  }

  @Delete('remove-account')
  @UseGuards(UserAuthGuard)
  removeAccount(@Req() request: Request & { user: UserAccessTokenPayload }) {
    return this.customerService.removeAccount(request.user.sub);
  }
}
