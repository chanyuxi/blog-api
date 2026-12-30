import type { ApiSuccessResponse } from '@chanyuxi/blog-contracts/api'

import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { map, Observable } from 'rxjs'

import { SKIP_ENVELOPE } from '../decorators'

/** Wrap the serialized payload with its request ID unless the route opts out. */
@Injectable()
export class ApiEnvelopeInterceptor implements NestInterceptor {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    if (
      this.reflector.getAllAndOverride<boolean>(SKIP_ENVELOPE, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return next.handle()
    }

    const request = context.switchToHttp().getRequest<{ id: string }>()

    return next.handle().pipe(
      map((data): ApiSuccessResponse<unknown> => ({
        data,
        meta: { requestId: request.id },
      })),
    )
  }
}
