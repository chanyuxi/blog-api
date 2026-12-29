import { profileSetupRequestSchema } from '@chanyuxi/blog-contracts/profiles'
import { expect, it } from 'vitest'

it('keeps roles out of client profile updates', () => {
  expect(
    profileSetupRequestSchema.parse({ bio: ' Hello ', role: 'owner' }),
  ).toEqual({ bio: 'Hello' })
})
