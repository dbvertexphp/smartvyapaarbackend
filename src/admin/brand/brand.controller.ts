// ravi added
// Brand admin controller - Add + Update + Delete
import {
  Body,
  Controller,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Delete, 
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { imageMulterOptions } from '../../common/multer/multer.config';
import { BrandService } from './brand.service';
import { AddBrandDto } from './dto/add-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';

@UseGuards(AuthGuard)
@Controller('admin/brand')
export class BrandController {
  constructor(private readonly brandService: BrandService) {}

  // POST /api/admin/brand/store
  @Post('store')
  @UseInterceptors(FileInterceptor('image', imageMulterOptions))
  async add(
    @Body() dto: AddBrandDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    const data = await this.brandService.add(dto, file);

    const image_full_url = `${req.protocol}://${req.get('host')}/uploads/brand/${data.image}`;

    return {
      message: 'Brand added successfully',
      data: { ...data, image_full_url },
    };
  }

  // POST /api/admin/brand/update/:id
  @Post('update/:id')
  @UseInterceptors(FileInterceptor('image', imageMulterOptions))
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBrandDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    const data = await this.brandService.update(id, dto, file);

    const image_full_url = `${req.protocol}://${req.get('host')}/uploads/brand/${data.image}`;

    return {
      message: 'Brand updated successfully',
      data: { ...data, image_full_url },
    };
  }

  // DELETE /api/admin/brand/delete/:id
  @Delete('delete/:id')
  async delete(@Param('id', ParseIntPipe) id: number) {
    await this.brandService.delete(id);
    return {
      message: 'Brand deleted successfully',
    };
  }
}