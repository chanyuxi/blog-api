import type { Auth } from '../factory'
import type { SessionRequest } from '../interface'
import type { CanActivate, ExecutionContext } from '@nestjs/common'

import { verifiedUserSchema } from '@chanyuxi/blog-contracts/auth'
import {
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { fromNodeHeaders } from 'better-auth/node'

import { BETTER_AUTH_TOKEN } from '../tokens'

import { IS_PUBLIC, OPTIONAL_SESSION } from './decorator'

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(BETTER_AUTH_TOKEN) private readonly betterAuth: Auth,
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
    const session = await this.betterAuth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    })

    const parsed = verifiedUserSchema.safeParse(session?.user)

    if (!parsed.success) {
      if (this.reflector.get<boolean>(OPTIONAL_SESSION, context.getHandler())) {
        return true
      }

      throw new UnauthorizedException()
    }

    request.identity = parsed.data

    return true
  }
}
