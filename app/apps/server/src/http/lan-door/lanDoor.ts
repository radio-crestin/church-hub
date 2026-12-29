import { isPlainRequest } from './isPlainRequest'
import { streamScreenDoor } from './streamScreenDoor'
import { buildUserAuthCookie, requestUserToken } from '../../middleware/auth'
import { refuseUntrustedRequest } from '../../middleware/origins'
import { burnReadSignIn } from '../../service/device-sign-ins/burnReadSignIn'
import { bringToMove } from '../../service/device-sign-ins/movedSignIns'
import { describeDirectLink } from '../../service/direct-link'
import { getLanHttpsPort } from '../../service/lan-access'
import { setRequestUnencrypted } from '../../utils/request-peer'
import type { FetchServer } from '../fetchServer'

const USER_LINK = /^\/api\/auth\/user\/([^/]+)$/
const MOVE = /^\/api\/direct-link\/moves\/([\w-]+)$/

/** What the door says to anything that has to come encrypted. */
const refusal = () =>
  Response.json(
    {
      error: 'encrypted_only',
      message: `Church Hub answers other devices only over an encrypted connection. Open its page in a browser, or update the app. A program uses https on port ${getLanHttpsPort() ?? 'none'}.`,
    },
    { status: 403, headers: { 'Cache-Control': 'no-store' } },
  )

/** The page of a sign-in link, which signs in inside the encrypted link. */
const toLinkPage = (token: string) =>
  new Response(null, {
    status: 302,
    // No fragment here: the browser keeps the link's own (its chat keys).
    headers: { Location: `/open-link/${token}`, 'Cache-Control': 'no-store' },
  })

/** A browser brings the sign-in it kept as a cookie, and lets go of it. */
function takeCookie(req: Request, code: string): Response {
  const token = requestUserToken(req)
  if (!token || !bringToMove(code, token)) {
    return Response.json({ error: 'No sign-in to move' }, { status: 404 })
  }
  const headers = new Headers()
  // Its own cookie, and one kept for this host alone.
  headers.append('Set-Cookie', buildUserAuthCookie(req, '', 0))
  headers.append('Set-Cookie', 'user_auth=; HttpOnly; Max-Age=0; Path=/')
  return new Response(null, { status: 204, headers })
}

/** Every sign-in a request carries: its cookie or header, its address. */
async function burnWhatWasRead(req: Request, url: URL): Promise<void> {
  const inPath = url.pathname.match(USER_LINK)?.[1]
  const tokens = [
    requestUserToken(req),
    req.headers.get('X-User-Auth'),
    url.searchParams.get('token'),
    inPath && decodeURIComponent(inPath),
  ]
  for (const token of new Set(tokens)) if (token) await burnReadSignIn(token)
}

/**
 * How far a request may go: `in` as any other, `file` to the app's own files
 * only, `stream` as a livestream screen, or the door's answer.
 */
export type DoorAnswer = 'in' | 'file' | 'stream' | 'upgraded' | Response

/**
 * The door of the church network. Another device's request with no encryption
 * gets the app's own files, the same for every church, and what its page needs
 * to open the encrypted link; a livestream screen gets what it draws. All
 * else, a sign-in first of all, is refused: it comes inside the link, over
 * https, or not at all (docs/direct-link.md).
 */
export async function lanDoor(
  req: Request,
  url: URL,
  server: FetchServer,
): Promise<DoorAnswer> {
  if (!isPlainRequest(req, server)) return 'in'
  setRequestUnencrypted(req)
  const untrusted = refuseUntrustedRequest(req)
  if (untrusted) return untrusted

  await burnWhatWasRead(req, url)
  const { pathname } = url
  const reads = req.method === 'GET' || req.method === 'HEAD'
  if (reads && pathname === '/api/direct-link') {
    return Response.json(
      {
        data: {
          needed: true,
          link: await describeDirectLink(),
          httpsPort: getLanHttpsPort(),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }
  const move = pathname.match(MOVE)?.[1]
  if (move && req.method === 'POST') return takeCookie(req, move)
  const linkToken = pathname.match(USER_LINK)?.[1]
  if (linkToken && reads) return toLinkPage(linkToken)

  const onStream = await streamScreenDoor(req, url, server)
  if (onStream === 'serve') return 'stream'
  if (onStream) return onStream

  const isApi = pathname.startsWith('/api/') || pathname.startsWith('/ws')
  // The boot screen's page asks how far the start is, and nothing more.
  if (reads && pathname === '/health') return 'in'
  return reads && !isApi && pathname !== '/ping' ? 'file' : refusal()
}
