import type { CheckPermission } from '../middleware/route-permissions'
import {
  type ChangeCountdownInput,
  changeCountdown,
  isCountdownOn,
  parseCountdownConfig,
  presentCountdownSlide,
  stopCountdown,
} from '../service/countdown'
import type { PresentationState } from '../service/presentation'
import { endScreenShareSession } from '../service/screen-share'

type HandleCors = (req: Request, res: Response) => Response

const PATH = '/api/countdown'
/** More at once is a slip; another time is set with `config`. */
const MAX_ADDED_SECONDS = 60 * 60

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function show(
  body: ChangeCountdownInput | null,
  onPresented: (state: PresentationState) => void,
): Response {
  if (!isCountdownOn()) {
    return json({ error: 'The countdown is off in Settings' }, 409)
  }
  const config = parseCountdownConfig(body?.config)
  if (!config) return json({ error: 'Invalid countdown settings' }, 400)
  endScreenShareSession()
  // On its own there are no next slides to stay over.
  const state = presentCountdownSlide({
    config: { ...config, display: 'slide' },
  })
  onPresented(state)
  return json({ data: state })
}

function change(body: ChangeCountdownInput | null): Response {
  const config =
    body?.config === undefined ? undefined : parseCountdownConfig(body.config)
  const { paused, addSeconds } = body ?? {}
  if (
    config === null ||
    (paused !== undefined && typeof paused !== 'boolean') ||
    (addSeconds !== undefined &&
      !(Math.abs(Number(addSeconds)) <= MAX_ADDED_SECONDS))
  ) {
    return json({ error: 'Invalid countdown change' }, 400)
  }
  const state = changeCountdown({ config, paused, addSeconds })
  if (!state) return json({ error: 'No countdown is running' }, 404)
  return json({ data: state })
}

/**
 * The countdown on the screens, for who runs the Control Room:
 *
 * - POST   /api/countdown `{ config }` shows one on its own, without a
 *   presentation (409 while the church keeps the countdown off)
 * - PATCH  /api/countdown `{ paused?, addSeconds?, config? }` changes the one
 *   running, a presentation's too (its item keeps its own settings)
 * - DELETE /api/countdown takes it off
 */
export async function handleCountdownRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  onPresented: (state: PresentationState) => void,
): Promise<Response | null> {
  if (url.pathname !== PATH) return null
  if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) return null
  const denied = checkPermission('control_room.control')
  if (denied) return denied

  if (req.method === 'DELETE') {
    return handleCors(req, json({ data: stopCountdown() }))
  }
  const body = (await req.json().catch(() => null)) as ChangeCountdownInput
  return handleCors(
    req,
    req.method === 'POST' ? show(body, onPresented) : change(body),
  )
}
