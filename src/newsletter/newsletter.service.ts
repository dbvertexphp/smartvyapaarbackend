import { HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { apiError } from '../api/v1/common/api-v1.helpers';
import { PrismaService } from '../prisma/prisma.service';
import { NewsletterSubscribeDto } from './dto/newsletter-subscribe.dto';

@Injectable()
export class NewsletterService {
  constructor(private readonly prisma: PrismaService) {}

  /** Exact Laravel NewsletterController@index — saves into `newsletters` table */
  async subscribe(dto: NewsletterSubscribeDto) {
    const existing = await this.prisma.newsletters.findFirst({
      where: { email: dto.email },
      select: { id: true },
    });

    if (existing) {
      throw new HttpException(apiError('email', 'The email has already been taken.'), 403);
    }

    const now = new Date();
    try {
      await this.prisma.newsletters.create({
        data: { email: dto.email, created_at: now, updated_at: now },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new HttpException(apiError('email', 'The email has already been taken.'), 403);
      }
      throw error;
    }

    return { message: 'Subscription successful' };
  }
}
