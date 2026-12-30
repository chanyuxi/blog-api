import type { SessionRequest } from '../interface'
import type { ExecutionContext } from '@nestjs/common'

import { createParamDecorator, SetMetadata } from '@nestjs/common'

export const IS_PUBLIC = Symbol('IS_PUBLIC')
export const OPTIONAL_SESSION = Symbol('OPTIONAL_SESSION')

/** Skip session lookup for a controller or handler, even for signed-in callers. */
export const Public = () => SetMetadata(IS_PUBLIC, true)

/**
 * Allow anonymous requests and attach a verified identity when available.
 * Apply to a handler only. A controller marked @Public() skips this lookup.
 */
export const OptionalSession = (): MethodDecorator => SetMetadata(OPTIONAL_SESSION, true)

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<SessionRequest>().identity,
)
