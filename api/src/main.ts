import 'reflect-metadata';
import { config } from 'dotenv';

config();

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app/app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    })
  );

  const port = process.env.PORT ? Number(process.env.PORT) : 3000;

  const host = process.env.HOST ?? '0.0.0.0';

  await app.listen(port, host);

  console.log(`API running on ${host}:${port}`);
}

bootstrap();
