// ravi added
// Laravel ke settings_update jaisa endpoint: POST /api/admin/settings (f_name, l_name, email, phone, image)
import {
  Body,
  Controller,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import { UpdateProfileDto } from '../auth/dto/update-profile.dto';
import { imageMulterOptions } from '../common/multer/multer.config';
import { UpdatePasswordDto } from '../auth/dto/update-password.dto';


@Controller('admin')
export class AdminController {
  constructor(private readonly authService: AuthService) {}

  @Post('settings')
  @UseGuards(AuthGuard)
  @UseInterceptors(FileInterceptor('image', imageMulterOptions))
  updateSettings(
    @Req() request: any,
    @Body() dto: UpdateProfileDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.authService.updateProfile(request.admin.sub, dto, image);
  }


  @Post('settings-password')
@UseGuards(AuthGuard)
updatePassword(
  @Req() request: any,
  @Body() dto: UpdatePasswordDto,
) {
  return this.authService.updatePassword(
    request.admin.sub,
    dto,
  );
}


}