import { getCloudIdentity } from './cloudIdentityStore'
import { getOwnerSession } from './ownerSession'
import type { RequestContext } from '../../../middleware/types'

/**
 * Whether the caller is the church's Church Hub Cloud owner: the one who
 * signed in here with the owner's Google account (the PC's own window, or
 * the local user who started that sign-in), while that session lasts. Only
 * Google's word counts: a local user's email, which users can edit, never.
 */
export async function isCloudOwnerCaller(
  context: RequestContext | null,
): Promise<boolean> {
  if (!context || context.screenLink) return false
  const session = getOwnerSession()
  const owner = (await getCloudIdentity())?.ownerEmail
  if (!session || !owner) return false
  if (session.email.toLowerCase() !== owner.toLowerCase()) return false
  const caller =
    context.userId ?? (context.authType === 'app' ? null : undefined)
  return caller !== undefined && session.signedInBy === caller
}
