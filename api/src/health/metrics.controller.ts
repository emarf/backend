import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { metrics } from '../ops/metrics';

@Public()
@Controller('metrics')
export class MetricsController {
  constructor() {}

  @Get()
  @Header('Content-Type', 'text/plain')
  check() {
    return metrics.render();
  }
}
