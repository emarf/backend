import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Pool } from 'pg';
import { Public } from '../auth/public.decorator';
import { formatLog } from '../ops/log';
import { getRequestId } from '../ops/request-id';

// Module 11, task 01. Kubernetes asks the app two different questions:
// GET /health (liveness): is the process alive? No dependencies, so a database outage does not
// restart every pod. GET /health/ready (readiness): can it serve traffic now? 503 when the
// database is down, and the pod gets no requests until it is back.
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly db: Pool) {}

  @Get()
  check() {
    return { status: 'ok' };
  }

  @Get('/ready')
  async ready() {
    try {
      await this.db.query('SELECT 1');
      return { status: 'ok' };
    } catch (error) {
      const requestId = getRequestId();
      console.log(
        formatLog('error', 'Readiness check failed: database unavailable', {
          error,
          requestId,
        }),
      );
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
}
