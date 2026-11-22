import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';

// Safely load .env into backend environment without exposing secrets
if (typeof (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile === 'function') {
  for (const envPath of ['.env', path.resolve(__dirname, '../.env'), path.resolve(__dirname, '../../.env')]) {
    try {
      if (fs.existsSync(envPath)) {
        (process as unknown as { loadEnvFile: (path?: string) => void }).loadEnvFile(envPath);
      }
    } catch {
      // ignore
    }
  }
}

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { BusinessModule } from './modules/business.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: true, credentials: true });
  app.set('trust proxy', true);

  // Business modules are wired statically through AppModule (business.module.ts).

  const swagger = new DocumentBuilder()
    .setTitle('Company OS API')
    .setDescription('AI-Native Company Operating System — REST API v1')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/v1/docs', app, SwaggerModule.createDocument(app as never, swagger));

  const port = Number(process.env.API_PORT || 4000);
  await app.listen(port, '0.0.0.0');
  Logger.log(`CompanyOS API listening on http://127.0.0.1:${port}/api/v1`, 'Bootstrap');
}
bootstrap();
