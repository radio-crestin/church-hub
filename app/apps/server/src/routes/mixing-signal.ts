import { MixingInputError } from '../service/mixing/console/mixingErrors'
import { getSignalSession } from '../service/mixing/signal/sessions/getSignalSession'
import { reportPhoneState } from '../service/mixing/signal/sessions/reportPhoneState'
import { signalAudio } from '../service/mixing/signal/sessions/signalAudio'
import {
  findPhoneState,
  findSignalSession,
  onSignalSession,
} from '../service/mixing/signal/sessions/signalSessionStore'
import { toSignalPageView } from '../service/mixing/signal/sessions/toSignalPageView'
import type { SignalEvent } from '../service/mixing/signal/sessions/types'

type HandleCors = (req: Request, res: Response) => Response

const ROUTE =
  /^\/api\/mixing\/signal\/([0-9a-f]{24})(?:\/(audio\.wav|phone|events))?$/

/** An open page's stream says it is alive this often, so no proxy or socket idles it out. */
const KEEP_ALIVE_MS = 20_000

const NO_STORE = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
}

const EXPIRED = 'This test signal link has expired'

/**
 * The phone test-signal page's own API (public: the link's 96-bit id is its
 * only key, like an invite, so the person holding the phone needn't have
 * paired). It reaches only its own session, never the console:
 *   GET  /api/mixing/signal/{id}            what the page shows
 *   GET  /api/mixing/signal/{id}/events     the same pushed as it changes, and the mic's level live (server-sent events)
 *   GET  /api/mixing/signal/{id}/audio.wav  the signal
 *   POST /api/mixing/signal/{id}/phone      {state, step, source, fileName?}: what the phone did
 */
export async function handleSignalPageRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
): Promise<Response | null> {
  const match = ROUTE.exec(url.pathname)
  if (!match) return null
  const [, id = '', part] = match
  const json = (status: number, body: unknown) =>
    handleCors(req, Response.json(body, { status, headers: NO_STORE }))
  const session = findSignalSession(id)
  if (!session) return json(404, { error: EXPIRED })

  if (req.method === 'GET' && part === undefined) {
    return json(200, { data: toSignalPageView(session, findPhoneState(id)) })
  }
  if (req.method === 'GET' && part === 'audio.wav') {
    return handleCors(
      req,
      new Response(signalAudio(id), {
        headers: { ...NO_STORE, 'Content-Type': 'audio/wav' },
      }),
    )
  }
  if (req.method === 'GET' && part === 'events') {
    return handleCors(req, signalEvents(id, req.signal))
  }
  if (req.method === 'POST' && part === 'phone') {
    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null
    try {
      reportPhoneState(id, {
        state: String(body?.state ?? ''),
        step: Number(body?.step),
        source: String(body?.source ?? ''),
        ...(typeof body?.fileName === 'string' && { fileName: body.fileName }),
      })
      return json(200, { data: { ok: true } })
    } catch (error) {
      if (error instanceof MixingInputError)
        return json(400, { error: error.message })
      throw error
    }
  }
  return json(405, { error: 'Method not allowed' })
}

/**
 * The page's live stream: its state now, then each change and the mic's level
 * while it is listened to. It closes once the page ends (done or cancelled)
 * or expires, so no stream is left open on a finished session.
 */
function signalEvents(id: string, abort: AbortSignal): Response {
  const encoder = new TextEncoder()
  let cleanUp = () => {}
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false
      const write = (event: SignalEvent) => {
        if (closed) return
        controller.enqueue(
          encoder.encode(
            `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
          ),
        )
        const ended =
          event.type === 'expired' ||
          (event.type === 'state' && event.view.status !== 'active')
        if (ended) close()
      }
      const keepAlive = setInterval(
        () => controller.enqueue(encoder.encode(': alive\n\n')),
        KEEP_ALIVE_MS,
      )
      let unsubscribe = () => {}
      cleanUp = () => {
        closed = true
        unsubscribe()
        clearInterval(keepAlive)
      }
      const close = () => {
        if (closed) return
        cleanUp()
        controller.close()
      }
      abort.addEventListener('abort', close, { once: true })
      write({
        type: 'state',
        view: toSignalPageView(getSignalSession(id), findPhoneState(id)),
      })
      if (!closed) unsubscribe = onSignalSession(id, write)
    },
    cancel() {
      cleanUp()
    },
  })
  return new Response(stream, {
    headers: {
      ...NO_STORE,
      'Content-Type': 'text/event-stream',
      Connection: 'keep-alive',
    },
  })
}
