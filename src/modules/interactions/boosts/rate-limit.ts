import { Injectable } from '@nestjs/common'
import { InjectThrottlerStorage, minutes, ThrottlerException, ThrottlerStorage } from '@nestjs/throttler'

const BOOST_RATE_LIMITS = { put: 10, withdraw: 20 }

@Injectable()
export class BoostRateLimit {
  constructor(@InjectThrottlerStorage() private readonly storage: ThrottlerStorage) {}

  async check(operation: keyof typeof BOOST_RATE_LIMITS, userId: string) {
    const group = `boost:${operation}`
    const { isBlocked } = await this.storage.increment(
      `${group}:${userId}`, minutes(1), BOOST_RATE_LIMITS[operation], 0, group,
    )

    if (isBlocked) {
      throw new ThrottlerException()
    }
  }
}
