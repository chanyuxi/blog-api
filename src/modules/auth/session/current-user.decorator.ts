import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

import { createParamDecorator } from '@nestjs/common'

export interface SessionRequest extends Request {
  identity: VerifiedUser
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<SessionRequest>().identity,
)
