import { APIError } from 'better-auth'

/**
 * better-auth's routes a browser may call: a provider's answer, its error
 * page and health check, and the email code sign-in (asking for a code,
 * signing in with it).
 */
const BROWSER_ROUTES = new Set([
  '/callback/:id',
  '/error',
  '/ok',
  '/email-otp/send-verification-otp',
  '/sign-in/email-otp',
])
/** The ones only our routes call, in-process (auth.api). */
const SERVER_ROUTES = new Set(['/sign-in/social', '/get-session', '/sign-out'])

/**
 * Closes every better-auth route we don't use (linking, unlinking, email
 * or profile changes, deletion, password routes, session lists…): our
 * routes do those, or nobody does.
 */
export function refuseClosedRoute(ctx: { path: string; request?: Request }): void {
  const open = ctx.request ? BROWSER_ROUTES : SERVER_ROUTES
  if (!open.has(ctx.path)) throw new APIError('NOT_FOUND', { message: 'Not found' })
}
