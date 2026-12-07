import { getCloudIdentity } from './cloudIdentityStore'
import type { RequestContext } from '../../../middleware/types'
import { getUserById } from '../../users/users'

/**
 * Whether the caller is the church's Church Hub Cloud owner: the church
 * computer's own window (its system token), or a user whose Google email
 * is the owner's. Another user here, even one who manages users, is not.
 */
export async function isCloudOwnerCaller(
  context: RequestContext | null,
): Promise<boolean> {
  if (!context) return false
  if (context.authType === 'app' && !context.userId) return true
  const owner = (await getCloudIdentity())?.ownerEmail
  const email = context.userId ? getUserById(context.userId)?.email : null
  return Boolean(owner && email && email.toLowerCase() === owner.toLowerCase())
}
