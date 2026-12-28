import { authAccount } from './account'
import { authSession } from './session'
import { authUser } from './user'
import { authVerification } from './verification'

export { authAccount } from './account'
export { auth } from './schema'
export { authSession } from './session'
export { authUser } from './user'
export { authVerification } from './verification'

export const authSchema = {
  account: authAccount,
  session: authSession,
  user: authUser,
  verification: authVerification,
}
