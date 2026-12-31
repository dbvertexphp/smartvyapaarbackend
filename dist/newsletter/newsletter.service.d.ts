import { PrismaService } from '../prisma/prisma.service';
import { NewsletterSubscribeDto } from './dto/newsletter-subscribe.dto';
export declare class NewsletterService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    subscribe(dto: NewsletterSubscribeDto): Promise<{
        message: string;
    }>;
}
