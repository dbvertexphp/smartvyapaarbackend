import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { NewsletterController } from './newsletter.controller';
import { NewsletterService } from './newsletter.service';

describe('NewsletterController', () => {
  let app: INestApplication;
  const newsletterServiceMock = {
    subscribe: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    newsletterServiceMock.subscribe.mockResolvedValue({
      message: 'Subscribed to newsletter successfully',
    });
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NewsletterController],
      providers: [
        { provide: NewsletterService, useValue: newsletterServiceMock },
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('normalizes and accepts a valid email address', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/newsletter/subscribe')
      .send({ email: '  ABC@gmail.com  ' })
      .expect(201)
      .expect({ message: 'Subscribed to newsletter successfully' });

    expect(newsletterServiceMock.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'abc@gmail.com' }),
    );
  });

  it('returns the already-subscribed message when the email is registered', async () => {
    newsletterServiceMock.subscribe.mockResolvedValue({
      message: 'Already subscribed to newsletter',
    });

    await request(app.getHttpServer())
      .post('/api/v1/newsletter/subscribe')
      .send({ email: 'abc@gmail.com' })
      .expect(201)
      .expect({ message: 'Already subscribed to newsletter' });
  });

  it.each([
    {},
    { email: '' },
    { email: '  ' },
    { email: 'not-an-email' },
    { email: 123 },
    { email: 'a'.repeat(250) + '@example.com' },
  ])('rejects invalid subscription body: %o', async (body) => {
    await request(app.getHttpServer())
      .post('/api/v1/newsletter/subscribe')
      .send(body)
      .expect(400);

    expect(newsletterServiceMock.subscribe).not.toHaveBeenCalled();
  });
});
