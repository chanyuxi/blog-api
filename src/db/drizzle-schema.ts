import { appSchema } from '@/db/schema/app'
import { authSchema } from '@/db/schema/auth'

export const schema = {
  ...authSchema,
  ...appSchema,
}
