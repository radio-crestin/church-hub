import { isLocalhost } from '../middleware/auth'
import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import {
  type AnalyticsConfig,
  CHURCH_COMPUTER_ANSWERS,
  getAnalyticsConfig,
  upsertAnalyticsEnabled,
  upsertComputerAnswer,
} from '../service/analytics'
import { USAGE_DATA_SETTING } from '../service/analytics/usageDataSetting'
import { broadcastSettingsUpdated } from '../websocket'

type HandleCors = (req: Request, res: Response) => Response

export const ANALYTICS_PATH = '/api/analytics'
export const COMPUTER_ANSWER_PATH = '/api/analytics/computer'

function respond(
  req: Request,
  handleCors: HandleCors,
  status: number,
  payload: unknown,
): Response {
  return handleCors(
    req,
    new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

/** A request from the church computer's own windows; the browser server has none (its requests all look local). */
const fromChurchComputer = (req: Request) =>
  CHURCH_COMPUTER_ANSWERS && isLocalhost(req)

/**
 * The installation's switch and id for everyone; the church computer's own
 * answer and device id only for its own windows (fromChurchComputer), which
 * follow it instead of asking for themselves.
 */
function consentFor(req: Request, config: AnalyticsConfig) {
  const { enabled, installId, computerAnswer, computerDeviceId } = config
  if (!fromChurchComputer(req)) return { enabled, installId }
  return {
    enabled,
    installId,
    computer: {
      answer: computerAnswer ?? null,
      deviceId: computerDeviceId ?? null,
    },
  }
}

/**
 * Every open window, on every device, asks again (GET /api/analytics) and
 * applies the change at once: the payload names it, never carries it.
 */
function announceChange(): void {
  broadcastSettingsUpdated('analytics', USAGE_DATA_SETTING)
}

/**
 * GET /api/analytics (PUBLIC) — whether the installation lets usage data be
 * sent, and its random id. Public because the client decides before any
 * login whether to start PostHog at all.
 */
export function handleAnalyticsConsentRead(
  req: Request,
  url: URL,
  handleCors: HandleCors,
): Response | null {
  if (url.pathname !== ANALYTICS_PATH || req.method !== 'GET') return null
  return respond(req, handleCors, 200, {
    data: consentFor(req, getAnalyticsConfig()),
  })
}

/** PUT /api/analytics/computer `{ accepted }` — the church computer's own answer, from this machine only. */
async function handleComputerAnswer(
  req: Request,
  handleCors: HandleCors,
): Promise<Response> {
  if (!fromChurchComputer(req)) {
    return respond(req, handleCors, 403, {
      error: 'Only the church computer answers for itself',
    })
  }
  const body = (await req.json().catch(() => null)) as {
    accepted?: unknown
  } | null
  if (typeof body?.accepted !== 'boolean') {
    return respond(req, handleCors, 400, {
      error: '`accepted` must be a boolean',
    })
  }
  const config = upsertComputerAnswer(body.accepted ? 'accepted' : 'declined')
  announceChange()
  return respond(req, handleCors, 200, { data: consentFor(req, config) })
}

/**
 * PUT /api/analytics `{ enabled }` — the installation's switch, for every
 * device (settings.edit); PUT /api/analytics/computer — see above.
 */
export async function handleAnalyticsRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  context: RequestContext | null,
): Promise<Response | null> {
  if (req.method !== 'PUT') return null
  if (url.pathname !== ANALYTICS_PATH && url.pathname !== COMPUTER_ANSWER_PATH)
    return null
  if (!context) return respond(req, handleCors, 401, { error: 'Unauthorized' })
  if (url.pathname === COMPUTER_ANSWER_PATH) {
    return handleComputerAnswer(req, handleCors)
  }
  const denied = requirePermission('settings.edit')(context)
  if (denied) return handleCors(req, denied)

  const body = (await req.json().catch(() => null)) as {
    enabled?: unknown
  } | null
  if (typeof body?.enabled !== 'boolean') {
    return respond(req, handleCors, 400, {
      error: '`enabled` must be a boolean',
    })
  }
  const config = upsertAnalyticsEnabled(body.enabled)
  announceChange()
  return respond(req, handleCors, 200, { data: consentFor(req, config) })
}
