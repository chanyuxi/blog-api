import type { BlogAuth } from './auth.factory'
import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

import { verifiedUserSchema } from '@chanyuxi/blog-contracts/auth'
import {
  createParamDecorator,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { fromNodeHeaders } from 'better-auth/node'

import { IS_PUBLIC } from '@/core/metadata'

import { BETTER_AUTH } from './auth.tokens'

interface SessionRequest extends Request {
  identity: VerifiedUser
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<SessionRequest>().identity,
)

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(BETTER_AUTH) private readonly auth: BlogAuth,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true
    }

    const request = context.switchToHttp().getRequest<SessionRequest>()
    const session = await this.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    })

    if (!session) {
      throw new UnauthorizedException()
    }

    const parsed = verifiedUserSchema.safeParse(session.user)

    if (!parsed.success) {
      throw new UnauthorizedException()
    }

    request.identity = parsed.data

    return true
  }
}
