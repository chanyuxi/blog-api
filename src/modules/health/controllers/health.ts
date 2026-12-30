import { Controller, Get, Inject, SerializeOptions } from '@nestjs/common'
import { SkipThrottle } from '@nestjs/throttler'
import { z } from 'zod'

import { Public } from '@/modules/auth/session/decorator'

import { HealthService } from '../services/health'

const liveSchema = z.object({ status: z.literal('ok') })
const readySchema = liveSchema.extend({
  dependencies: z.object({
    postgres: z.literal('ok'),
    redis: z.enum(['ok', 'disabled']),
  }),
})

@Controller('health')
@Public()
@SkipThrottle()
export class HealthController {
  constructor(
    @Inject(HealthService) private readonly healthService: HealthService,
  ) {}

  @Get('live')
  @SerializeOptions({ schema: liveSchema })
  live() {
    return { status: 'ok' }
  }

  @Get('ready')
  @SerializeOptions({ schema: readySchema })
  ready() {
    return this.healthService.checkReadiness()
  }
}
