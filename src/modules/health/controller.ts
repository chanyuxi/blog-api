import { Controller, Get, Inject } from '@nestjs/common'
import { SkipThrottle } from '@nestjs/throttler'

import { Public } from '@/core/http/decorators'

import { HealthService } from './service'

@Controller('health')
@Public()
@SkipThrottle()
export class HealthController {
  constructor(
    @Inject(HealthService) private readonly healthService: HealthService,
  ) {}

  @Get('live')
  live() {
    return { status: 'ok' }
  }

  @Get('ready')
  ready() {
    return this.healthService.checkReadiness()
  }
}
