import { LINK_SIGN_IN_COOKIE } from '@church-hub/chat-crypto'

import { userLinkConfirmPage } from './userLinkConfirmPage'
import {
  buildUserAuthCookie,
  SESSION_COOKIE_MAX_AGE_SECONDS,
} from '../../middleware/auth'
import { isOpenedByUser } from '../../middleware/origins'
import { accessLinkUserId } from '../../service/access-links'
import { deviceSignInUserId } from '../../service/device-sign-ins'
import { getUserById, getUserByToken } from '../../service/users'

type HandleCors = (req: Request, res: Response) => Response

const USER_LINK = /^\/api\/auth\/user\/([^/]+)$/

/**
 * A user's sign-in link (the QR code in Settings > Users and Phones, and
 * the network access links of the share dialog, `acc_` tokens):
 * - GET opened by the user (scanned, typed, pasted, as the browser says)
 *   signs this device in and goes to the app on the host it was opened from;
 * - any other GET asks first, with a button that posts the link back: one
 *   opened by another site's page, and every one over plain http on the
 *   network, where browsers don't say who opened it;
 * - POST (that button, origin-checked like every write) signs in.
 * Signing in also marks the page it lands on for a minute
 * (LINK_SIGN_IN_COOKIE): the proof it needs to keep the chat keys in the
 * link's fragment, which no other page's address may plant.
 */
export async function handleUserLinkRoute(
  req: Request,
  url: URL,
  handleCors: HandleCors,
): Promise<Response | null> {
  const match = url.pathname.match(USER_LINK)
  if (!match?.[1] || (req.method !== 'GET' && req.method !== 'POST')) {
    return null
  }

  const token = decodeURIComponent(match[1])
  // An access link's, or a code's from before the network was encrypted.
  const linkedUserId = accessLinkUserId(token) ?? deviceSignInUserId(token)
  const user =
    linkedUserId === null
      ? await getUserByToken(token)
      : getUserById(linkedUserId)
  if (!user || !user.isActive) {
    return handleCors(
      req,
      Response.json(
        { error: 'Invalid or inactive user token' },
        { status: 401 },
      ),
    )
  }

  if (req.method === 'GET' && !isOpenedByUser(req)) {
    return handleCors(req, userLinkConfirmPage(user.name))
  }

  const headers = new Headers({ Location: '/' })
  headers.append(
    'Set-Cookie',
    buildUserAuthCookie(req, token, SESSION_COOKIE_MAX_AGE_SECONDS),
  )
  headers.append(
    'Set-Cookie',
    `${LINK_SIGN_IN_COOKIE}=1; Path=/; Max-Age=60; SameSite=Lax`,
  )
  return handleCors(
    req,
    new Response(null, {
      status: req.method === 'POST' ? 303 : 302,
      headers,
    }),
  )
}
