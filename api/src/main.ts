import 'reflect-metadata';
import { config } from 'dotenv';

// Configuration lives outside the application folder on a Windows install.
// APP_ENV_FILE points at that file so the service does not depend on its
// working directory.
config({ path: process.env.APP_ENV_FILE || '.env' });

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

  // Close Prisma and HTTP connections when the Windows service stops.
  app.enableShutdownHooks();

  const port = process.env.PORT ? Number(process.env.PORT) : 3000;

  const host = process.env.HOST ?? '0.0.0.0';

  await app.listen(port, host);

  console.log(`API running on ${host}:${port}`);
}

bootstrap().catch((error) => {
  console.error('API failed to start:', error);
  process.exit(1);
});
