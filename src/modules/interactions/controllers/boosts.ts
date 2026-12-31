import type { BoostTarget } from '@/shared/boosts/interface'
import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type {
  Boost,
  BoostList,
  BoostListQuery,
  DeleteBoostResponse,
  PutBoostRequest,
  WithdrawBoostResponse,
} from '@chanyuxi/blog-contracts/interactions'

import {
  boostIdSchema,
  boostListQuerySchema,
  boostListSchema,
  boostSchema,
  commentIdSchema,
  deleteBoostResponseSchema,
  putBoostRequestSchema,
  viewerBoostSchema,
  withdrawBoostResponseSchema,
} from '@chanyuxi/blog-contracts/interactions'
import { postIdSchema } from '@chanyuxi/blog-contracts/posts'
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  Param,
  Put,
  Query,
  SerializeOptions,
} from '@nestjs/common'
import { z } from 'zod'

import { validate } from '@/core/http/pipe'
import { CurrentUser, Public } from '@/modules/auth/session/decorator'

import { BoostsService } from '../services/boosts'

const targetPipe = validate(
  z.object({ commentId: commentIdSchema.optional(), id: postIdSchema }),
)

@Controller(['posts/:id', 'posts/:id/comments/:commentId'])
export class BoostsController {
  constructor(
    @Inject(BoostsService) private readonly boostsService: BoostsService,
  ) {}

  @Delete('boosts/:boostId')
  @Header('Cache-Control', 'private, no-store')
  @SerializeOptions({ schema: deleteBoostResponseSchema })
  delete(
    @CurrentUser() user: VerifiedUser,
    @Param(targetPipe) target: BoostTarget,
    @Param('boostId', validate(boostIdSchema)) boostId: string,
  ): Promise<DeleteBoostResponse> {
    return this.boostsService.delete(user.id, target, boostId)
  }

  @Get('boost')
  @Header('Cache-Control', 'private, no-store')
  @SerializeOptions({ schema: viewerBoostSchema })
  get(
    @CurrentUser() user: VerifiedUser,
    @Param(targetPipe) target: BoostTarget,
  ): Promise<Boost | null> {
    return this.boostsService.get(user.id, target)
  }

  @Get('boosts')
  @Public()
  @SerializeOptions({ schema: boostListSchema })
  list(
    @Param(targetPipe) target: BoostTarget,
    @Query(validate(boostListQuerySchema)) query: BoostListQuery,
  ): Promise<BoostList> {
    return this.boostsService.list(target, query)
  }

  @Header('Cache-Control', 'private, no-store')
  @Put('boost')
  @SerializeOptions({ schema: boostSchema })
  put(
    @CurrentUser() user: VerifiedUser,
    @Param(targetPipe) target: BoostTarget,
    @Body(validate(putBoostRequestSchema)) request: PutBoostRequest,
  ): Promise<Boost> {
    return this.boostsService.put(user.id, target, request.body)
  }

  @Delete('boost')
  @Header('Cache-Control', 'private, no-store')
  @SerializeOptions({ schema: withdrawBoostResponseSchema })
  withdraw(
    @CurrentUser() user: VerifiedUser,
    @Param(targetPipe) target: BoostTarget,
  ): Promise<WithdrawBoostResponse> {
    return this.boostsService.withdraw(user.id, target)
  }
}
