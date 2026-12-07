import { combinedAuthMiddleware } from '../middleware'
import { canSeeUserEmails, getLocalUsers } from '../service/users'

/**
 * GET /api/auth/local-users → { data: LocalUser[] }
 * Public: the login picker lists the active accounts before anyone signs in.
 * Each account's Google email is added only for a signed-in caller who may
 * see users (canSeeUserEmails), so the public list never carries it.
 */
export async function handleLocalUsers(req: Request): Promise<Response> {
  const { context } = await combinedAuthMiddleware(req)
  return Response.json({ data: getLocalUsers(canSeeUserEmails(context)) })
}
