import { getCloudIdentity } from './cloudIdentityStore'
import { isOwnerSessionCaller } from './isOwnerSessionCaller'
import { getOwnerSession } from './ownerSession'
import type { RequestContext } from '../../../middleware/types'

/**
 * Whether the caller is the church's Church Hub Cloud owner: the one who
 * signed in here with the owner's Google account (isOwnerSessionCaller),
 * that account owning the church. Only Google's word counts: a local
 * user's email, which users can edit, never.
 */
export async function isCloudOwnerCaller(
  context: RequestContext | null,
): Promise<boolean> {
  if (!isOwnerSessionCaller(context)) return false
  const owner = (await getCloudIdentity())?.ownerEmail
  const email = getOwnerSession()?.email
  return Boolean(owner && email && email.toLowerCase() === owner.toLowerCase())
}
