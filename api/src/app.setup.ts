import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { ALLOWED_ORIGINS } from './allowed-origins';
import { csrf } from './csrf.middleware';
import { requestId } from './ops/request-id';
import { MetricsInterceptor } from './ops/metrics.interceptor';

// App-wide configuration (pipes, filters, prefixes...).
// Used both by main.ts and by the e2e tests, so the tests run the app exactly as in production.
export function setupApp(app: INestApplication): void {
  app.use(requestId);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalInterceptors(new MetricsInterceptor());
  app.enableShutdownHooks();
  app.use(cookieParser());
  app.enableCors({
    origin: ALLOWED_ORIGINS,
    credentials: true,
  });
  app.use(csrf);
}
