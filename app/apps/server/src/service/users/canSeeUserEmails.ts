import type { RequestContext } from '../../middleware/types'

/**
 * Whether a caller may see other users' Google emails: a super admin, the
 * system token, or a signed-in user holding `users.view`. Never an anonymous
 * caller, a screen link, or this machine's cookie-less display surfaces
 * (which are granted every `.view` permission but are nobody).
 */
export function canSeeUserEmails(context: RequestContext | null): boolean {
  if (!context || context.screenLink) return false
  if (context.authType === 'app') return true
  return (
    context.userId !== undefined &&
    context.permissions?.includes('users.view') === true
  )
}
