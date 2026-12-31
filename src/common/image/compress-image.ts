// ravi added
// Shared helper: koi bhi image ko resize + compress karke webp bana deta hai (sab modules reuse karenge)
import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

// Yahan se size aur quality badal sakte hain
const MAX_SIZE = 800; // width / height max 800px (profile photo ke liye kaafi)
const WEBP_QUALITY = 80; // 1-100, jitna kam utni chhoti file

export async function compressImage(buffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(buffer)
      .rotate() // mobile photo ki orientation theek karta hai
      .resize({
        width: MAX_SIZE,
        height: MAX_SIZE,
        fit: 'inside', // ratio same rehta hai, image stretch nahi hoti
        withoutEnlargement: true, // chhoti image ko bada nahi karta
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    // File image nahi hai ya kharab hai (jaise txt file ka naam .png rakh diya)
    throw new BadRequestException('Image file sahi nahi hai');
  }
}