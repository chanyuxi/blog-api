import type { BoostCursor, BoostRecord, BoostTarget } from '@/shared/boosts/interface'

export type BoostSelector = { authorId: string } | { boostId: string }

export interface BoostsRepositoryPort {
  get: (target: BoostTarget, userId: string) => Promise<BoostRecord | null | undefined>
  list: (target: BoostTarget, take: number, after?: BoostCursor) => Promise<BoostRecord[] | undefined>
  put: (target: BoostTarget, authorId: string, body: string) => Promise<'full' | BoostRecord | undefined>
  remove: (target: BoostTarget, selector: BoostSelector) => Promise<null | string | undefined>
}
