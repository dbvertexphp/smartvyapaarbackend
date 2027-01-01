import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as fs from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';

// Ensure PostgreSQL BigInt columns serialize cleanly to JSON numbers
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function () {
  return Number(this);
};

async function bootstrap() {
  const port = Number(process.env.PORT ?? 3001);
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const uploadsDir = join(process.cwd(), 'uploads');
  const storageDir = process.env.STORAGE_PATH || join(process.cwd(), 'storage');
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(storageDir, { recursive: true });

  // Serve newly uploaded images and existing storage images cleanly from inside backend
  app.useStaticAssets(uploadsDir, { prefix: '/uploads/' });
  app.useStaticAssets(storageDir, { prefix: '/uploads/' });
  app.useStaticAssets(uploadsDir, { prefix: '/storage/' });
  app.useStaticAssets(storageDir, { prefix: '/storage/' });

  const allowedOrigins = [
    'http://localhost:4200',
    'http://localhost:3000',
    process.env.FRONTEND_URL,
  ].filter(Boolean) as string[];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  await app.listen(port);
  const logger = new Logger('Bootstrap');
  logger.log(`Server URL: http://localhost:${port}/api`);
  logger.log(`Admin Login URL: http://localhost:${port}/api/auth/login`);
  logger.log(`API v1 URL: http://localhost:${port}/api/v1`);
}
bootstrap();
