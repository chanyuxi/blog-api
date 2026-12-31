import type { BoostsRepositoryPort } from '../boosts/interface'
import type { UserProfilesPort } from '@/modules/user-profiles/interface'
import type { BoostTarget } from '@/shared/boosts/interface'
import type { Boost, BoostList, BoostListQuery, DeleteBoostResponse, WithdrawBoostResponse } from '@chanyuxi/blog-contracts/interactions'

import { Inject, Injectable } from '@nestjs/common'

import { HttpError } from '@/core/http/error'
import { UserProfilesService } from '@/modules/user-profiles/services/profile'
import { toBoost } from '@/shared/boosts/mapper'
import { boostCursor } from '@/shared/boosts/pagination'
import { paginate } from '@/shared/pagination/paginate'

import { BoostRateLimit } from '../boosts/rate-limit'
import { BoostsRepository } from '../repository/boosts'

@Injectable()
export class BoostsService {
  constructor(
    @Inject(BoostsRepository) private readonly boostsRepository: BoostsRepositoryPort,
    @Inject(UserProfilesService) private readonly userProfilesService: UserProfilesPort,
    @Inject(BoostRateLimit) private readonly boostRateLimit: BoostRateLimit,
  ) {}

  async delete(userId: string, target: BoostTarget, boostId: string): Promise<DeleteBoostResponse> {
    const role = await this.userProfilesService.getRole(userId)

    if (role !== 'owner' && role !== 'admin') {
      throw HttpError.forbidden('You do not have permission to delete this Boost')
    }

    const id = await this.boostsRepository.remove(target, { boostId })

    if (!id) {
      throw HttpError.notFound('Boost not found')
    }

    return { id }
  }

  async get(userId: string, target: BoostTarget): Promise<Boost | null> {
    const result = requireTarget(await this.boostsRepository.get(target, userId))

    return result && toBoost(result)
  }

  async list(target: BoostTarget, query: BoostListQuery): Promise<BoostList> {
    const { items, nextCursor } = await paginate({
      ...query,
      codec: boostCursor(target),
      fetch: async (take, after) => requireTarget(await this.boostsRepository.list(target, take, after)),
    })

    return { items: items.map(toBoost), nextCursor }
  }

  async put(userId: string, target: BoostTarget, body: string): Promise<Boost> {
    await this.boostRateLimit.check('put', userId)
    const result = requireTarget(await this.boostsRepository.put(target, userId, body))

    if (result === 'full') {
      throw HttpError.boostLimitReached()
    }

    return toBoost(result)
  }

  async withdraw(userId: string, target: BoostTarget): Promise<WithdrawBoostResponse> {
    await this.boostRateLimit.check('withdraw', userId)
    const id = requireTarget(await this.boostsRepository.remove(target, { authorId: userId }))

    return { removed: id !== null }
  }
}

function requireTarget<T>(value: T | undefined): T {
  if (value === undefined) {
    throw HttpError.notFound('Boost target not found')
  }

  return value
}
