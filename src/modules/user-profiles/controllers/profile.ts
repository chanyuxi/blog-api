import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { Me, ProfileSetupRequest } from '@chanyuxi/blog-contracts/profiles'

import { meSchema, profileSetupRequestSchema } from '@chanyuxi/blog-contracts/profiles'
import { Body, Controller, Get, Inject, Put, SerializeOptions } from '@nestjs/common'

import { PerMinute } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { CurrentUser } from '@/modules/auth/session/decorator'

import { toMe } from '../mapper'
import { UserProfilesService } from '../services/profile'

@Controller('me')
@SerializeOptions({ schema: meSchema })
export class UserProfilesController {
  constructor(
    @Inject(UserProfilesService)
    private readonly userProfilesService: UserProfilesService,
  ) {}

  @PerMinute(10)
  @Put('profile')
  async complete(
    @CurrentUser() user: VerifiedUser,
    @Body(validate(profileSetupRequestSchema))
    body: ProfileSetupRequest,
  ): Promise<Me> {
    const profile = await this.userProfilesService.completeSetup(user.id, body, user.name)

    return toMe(user, profile)
  }

  @Get()
  async me(@CurrentUser() user: VerifiedUser): Promise<Me> {
    const profile = await this.userProfilesService.getProfile(user.id, user.name)

    return toMe(user, profile)
  }
}
