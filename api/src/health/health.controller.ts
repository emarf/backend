import { Controller, Get } from '@nestjs/common';
import { Pool } from 'pg';
import { Public } from '../auth/public.decorator';

// Module 11, task 01. Kubernetes and Docker ask the app two different questions, and this
// controller answers both with one endpoint.
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly db: Pool) {}

  @Get()
  async check() {
    await this.db.query('SELECT 1');
    return { status: 'ok' };
  }
}
