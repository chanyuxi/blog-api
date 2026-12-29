import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { Me, ProfileSetupRequest } from '@chanyuxi/blog-contracts/profiles'

import { profileSetupRequestSchema } from '@chanyuxi/blog-contracts/profiles'
import { Body, Controller, Get, HttpCode, Inject, Put } from '@nestjs/common'

import { PerMinute } from '@/core/http/decorators'
import { validate } from '@/core/http/validation.pipe'
import { CurrentUser } from '@/modules/auth/session/current-user.decorator'

import { UserProfilesService } from './profiles.service'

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
    @Body(validate(profileSetupRequestSchema))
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
