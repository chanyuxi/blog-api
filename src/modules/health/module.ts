import { Module } from '@nestjs/common'

import { HealthController } from './controllers/health'
import { HealthService } from './services/health'

@Module({ controllers: [HealthController], providers: [HealthService] })
export class HealthModule {}
