import { isLocalhost } from './auth'
import type { RequestContext } from './types'

/** What makes a sign-in, or shows one: codes, links, devices, passwords. */
const SIGN_INS = [
  /^\/api\/users(\/|$)/,
  /^\/api\/access-links(\/|$)/,
  /^\/api\/direct-link\/codes$/,
  /^\/api\/old-sign-ins$/,
  /^\/api\/sync\/cloud\/(devices|owner|join)(\/|$)/,
  /^\/api\/remote-access\/reset$/,
]

/** Reading is fine where no sign-in is shown (withoutTokens); links are ones. */
const onlyReads = (req: Request, pathname: string) =>
  req.method === 'GET' && !pathname.startsWith('/api/access-links')

/** The people as such a sign-in sees them: without their codes. */
export const withoutTokens = <T extends { token: string }>(people: T[]): T[] =>
  people.map((person) => ({ ...person, token: '' }))

/**
 * A sign-in that may have been copied (RequestContext.openSignIn) makes no
 * other and sees none, from another device: whoever copied it would trade it
 * for one that opens terminals. Its owner opens Church Hub with a new code.
 */
export function refuseOpenSignIn(
  req: Request,
  pathname: string,
  context: RequestContext | null,
): Response | null {
  if (!context?.openSignIn || isLocalhost(req)) return null
  if (!SIGN_INS.some((path) => path.test(pathname))) return null
  if (onlyReads(req, pathname)) return null
  return Response.json(
    {
      error: 'new_code_needed',
      message:
        'Open Church Hub on this device with a new code (Settings › Phones on the church computer) to manage people and codes.',
    },
    { status: 403 },
  )
}
