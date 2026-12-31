import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { NewsletterService } from './newsletter.service';

describe('NewsletterService', () => {
  let service: NewsletterService;
  const prismaMock = {
    newsletterSubscriber: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prismaMock.newsletterSubscriber.findUnique.mockResolvedValue(null);
    prismaMock.newsletterSubscriber.create.mockResolvedValue({ id: 1 });
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NewsletterService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();
    service = module.get(NewsletterService);
  });

  it('creates a new subscriber and returns a success message', async () => {
    const result = await service.subscribe({ email: 'abc@gmail.com' });

    expect(prismaMock.newsletterSubscriber.findUnique).toHaveBeenCalledWith({
      where: { email: 'abc@gmail.com' },
      select: { id: true },
    });
    expect(prismaMock.newsletterSubscriber.create).toHaveBeenCalledWith({
      data: { email: 'abc@gmail.com' },
    });
    expect(result).toEqual({
      message: 'Subscribed to newsletter successfully',
    });
  });

  it('returns an already-subscribed message for an existing email', async () => {
    prismaMock.newsletterSubscriber.findUnique.mockResolvedValue({ id: 1 });

    const result = await service.subscribe({ email: 'abc@gmail.com' });

    expect(prismaMock.newsletterSubscriber.create).not.toHaveBeenCalled();
    expect(result).toEqual({ message: 'Already subscribed to newsletter' });
  });
});
