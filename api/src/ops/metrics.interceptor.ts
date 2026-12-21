// api/src/ops/metrics.interceptor.ts
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { metrics } from './metrics';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const start = performance.now();

    res.once('finish', () => {
      metrics.observe({
        method: req.method,
        route: req.route?.path,
        path: req.path,
        status: res.statusCode,
        seconds: (performance.now() - start) / 1000,
      });
    });

    return next.handle();
  }
}
