import { NewsletterService } from './newsletter.service';
import { NewsletterSubscribeDto } from './dto/newsletter-subscribe.dto';
export declare class NewsletterController {
    private readonly newsletterService;
    constructor(newsletterService: NewsletterService);
    subscribe(dto: NewsletterSubscribeDto): Promise<{
        message: string;
    }>;
}
