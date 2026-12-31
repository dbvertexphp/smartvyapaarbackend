// ravi added
// Shared multer settings (sab modules reuse karenge): file memory mein aati hai, sirf image allowed, max 2MB
import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';

export const imageMulterOptions = {
  // Memory storage: validation pass hone ke baad hi file disk pe likhte hain
  storage: memoryStorage(),
  // Sirf png / jpg / webp / gif allowed
  fileFilter: (_req: any, file: Express.Multer.File, cb: any) => {
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype)) {
      return cb(
        new BadRequestException('Sirf png, jpg, webp ya gif image allowed hai'),
        false,
      );
    }
    cb(null, true);
  },
//   limits: { fileSize: 2 * 1024 * 1024 },
  // ravi added
  // Max upload 20MB (compress hone se pehle ki limit, server ki memory bachane ke liye)
  limits: { fileSize: 20 * 1024 * 1024 },
};