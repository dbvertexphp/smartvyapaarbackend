import { Body, Controller, Post } from '@nestjs/common';
import { NewsletterService } from './newsletter.service';
import { NewsletterSubscribeDto } from './dto/newsletter-subscribe.dto';

@Controller('v1/newsletter')
export class NewsletterController {
  constructor(private readonly newsletterService: NewsletterService) {}

  @Post('subscribe')
  subscribe(@Body() dto: NewsletterSubscribeDto) {
    return this.newsletterService.subscribe(dto);
  }
}
