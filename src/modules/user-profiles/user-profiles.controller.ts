import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { Me, ProfileSetupRequest } from '@chanyuxi/blog-contracts/profiles'

import {
  ProfileSetupErrorCode,
  profileSetupRequestSchema,
} from '@chanyuxi/blog-contracts/profiles'
import { Body, Controller, Get, HttpCode, Inject, Put } from '@nestjs/common'

import { validate } from '@/core/http'
import { PerMinute } from '@/core/metadata'
import { CurrentUser } from '@/modules/auth/auth.session.guard'

import { UserProfilesService } from './user-profiles.service'

@Controller('me')
export class UserProfilesController {
  constructor(
    @Inject(UserProfilesService) private readonly profiles: UserProfilesService,
  ) {}

  @HttpCode(200)
  @PerMinute(10)
  @Put('profile')
  async complete(
    @CurrentUser() user: VerifiedUser,
    @Body(
      validate(profileSetupRequestSchema, ProfileSetupErrorCode.InvalidRequest),
    )
    body: ProfileSetupRequest,
  ): Promise<Me> {
    return {
      ...user,
      profile: await this.profiles.completeSetup(user.id, body, user.name),
    }
  }

  @Get()
  async me(@CurrentUser() user: VerifiedUser): Promise<Me> {
    return {
      ...user,
      profile: await this.profiles.getProfile(user.id, user.name),
    }
  }
}
