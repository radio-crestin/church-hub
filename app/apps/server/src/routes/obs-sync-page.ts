import { MixingConflictError } from '../service/mixing/console/mixingErrors'
import { mixingLogger } from '../service/mixing/logger'
import { signalPageHtml } from '../service/mixing/obs/page/signalPageHtml'
import { publicSyncState } from '../service/mixing/obs/run/publicSyncState'
import {
  type SyncSignal,
  signalSyncTest,
} from '../service/mixing/obs/run/signalSyncTest'

type HandleCors = (req: Request, res: Response) => Response

const PAGE = /^\/obs-sync\/([\w-]{8,64})\/(ready|switch|done|cancel|state)?$/

/** Inline script and style, and requests back to this server only. */
const PAGE_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

const languageOf = (req: Request) =>
  req.headers.get('accept-language')?.toLowerCase().startsWith('ro')
    ? 'ro'
    : 'en'

/**
 * The camera sync's flash page for phones on the network, served while a
 * test waits for it (public: the test's random token is the key, and it
 * dies with the test):
 * - GET  /obs-sync/{token}/        the page
 * - GET  /obs-sync/{token}/state   how the test went (status, each camera's delay)
 * - POST /obs-sync/{token}/ready   OBS records; answers the pattern to play
 * - POST /obs-sync/{token}/switch  the first round is over: OBS changes to the mixer's other sound
 * - POST /obs-sync/{token}/done    the last flash was shown
 * - POST /obs-sync/{token}/cancel  stop; OBS is put back
 */
export async function handleObsSyncPageRoute(
  req: Request,
  url: URL,
  handleCors: HandleCors,
): Promise<Response | null> {
  const match = url.pathname.match(PAGE)
  if (!match?.[1]) return null
  const token = match[1]
  const action = match[2]
  const state = publicSyncState(token)
  if (!state) {
    return handleCors(
      req,
      json({ error: 'This sync test is over: start a new one.' }, 404),
    )
  }
  if (!action && req.method === 'GET') {
    return new Response(signalPageHtml(languageOf(req)), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': PAGE_CSP,
        'Referrer-Policy': 'no-referrer',
      },
    })
  }
  if (action === 'state' && req.method === 'GET') {
    return handleCors(req, json(state))
  }
  if (action && action !== 'state' && req.method === 'POST') {
    try {
      return handleCors(
        req,
        json(await signalSyncTest(action as SyncSignal, token)),
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!(error instanceof MixingConflictError)) {
        mixingLogger.error('OBS sync page signal failed', {
          action,
          error: message,
        })
      }
      return handleCors(req, json({ error: message }, 409))
    }
  }
  return handleCors(req, json({ error: 'Not allowed' }, 405))
}
