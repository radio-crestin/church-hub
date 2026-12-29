import { isOldSignIn } from './deviceSignIns'
import { isLocalhost, requestUserToken } from '../../middleware/auth'
import type { UserWithPermissions } from '../users/types'

/**
 * The account's sign-in of now, for a window of this computer still signed
 * in with the one from before the network was encrypted: so "Stop old codes"
 * never signs the church computer itself out. Undefined for anyone else.
 */
export function signInRenewedHere(
  req: Request,
  user: UserWithPermissions,
): string | undefined {
  const token = requestUserToken(req)
  if (!token || !isLocalhost(req) || !isOldSignIn(token)) return undefined
  return user.token || undefined
}
