import { getOwnerSession } from './ownerSession'
import type { RequestContext } from '../../../middleware/types'

/**
 * Whether the caller is who signed in on this PC with Google for the owner
 * session (the PC's own window, or the local user who started that
 * sign-in), while it lasts: the only one here who may act with it.
 */
export function isOwnerSessionCaller(context: RequestContext | null): boolean {
  const session = getOwnerSession()
  if (!session || !context || context.screenLink) return false
  const caller =
    context.userId ?? (context.authType === 'app' ? null : undefined)
  return caller !== undefined && session.signedInBy === caller
}
