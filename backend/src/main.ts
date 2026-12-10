import { requestSecurity, authRateLimit } from './auth/request-security.js';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  // Enable only behind our reverse proxy, which overwrites X-Forwarded-For.
  app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);
  app.use(requestSecurity);
  app.use(authRateLimit);
  // The API accepts JSON only; compressed bodies are unnecessary for our clients.
  app.useBodyParser('json', { limit: '20mb', inflate: false });
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.enableCors({ origin: process.env.FRONTEND_ORIGIN?.split(',') ?? ['http://localhost:5173', 'http://localhost:8080'], credentials: true });
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
