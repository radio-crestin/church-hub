import { READ_LIVESTREAM } from './livestream-permissions'
import { holdsPermission } from '../middleware/permissions'
import {
  type CheckPermission,
  checkRoutePermission,
  type RoutePermission,
} from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import {
  clearStartError,
  isStreamStartInProgress,
} from '../service/livestream/stream-control'
import {
  clearStreamEngineError,
  getIngestKey,
  getStreamEngineStatus,
  getStreamSourceConfig,
  ingestAddresses,
  keepObsOnChurchHub,
  listCaptureDevices,
  ObsTooOldError,
  obsRelaySetup,
  pickVideoEncoder,
  pointObsToChurchHub,
  renewIngestKey,
  restoreObsStreamService,
  type StreamSourceConfigUpdate,
  srtCallerUrl,
  updateStreamSourceConfig,
} from '../service/livestream/stream-engine'
import { getStreamSession } from '../service/livestream/stream-session'
import { createLogger } from '../utils/logger'
import { toErrorMessage } from '../utils/toErrorMessage'

const logger = createLogger('stream-source-routes')

type HandleCors = (req: Request, res: Response) => Response

const BASE = '/api/livestream/source'

/**
 * Livestream › Stream source: where the stream's video comes from (OBS
 * straight to YouTube, OBS through Church Hub, or a camera). Reading needs
 * the Livestream page or the settings (READ_LIVESTREAM; the device list and
 * the encoder probe too), changing `settings.edit`.
 */
export const STREAM_SOURCE_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${BASE}/config`, permission: READ_LIVESTREAM },
  { method: 'PUT', path: `${BASE}/config`, permission: 'settings.edit' },
  { method: 'POST', path: `${BASE}/ingest-key`, permission: 'settings.edit' },
  { method: 'GET', path: `${BASE}/devices`, permission: READ_LIVESTREAM },
  { method: 'GET', path: `${BASE}/encoder`, permission: READ_LIVESTREAM },
  { method: 'GET', path: `${BASE}/status`, permission: READ_LIVESTREAM },
  { method: 'GET', path: `${BASE}/obs`, permission: READ_LIVESTREAM },
  {
    method: 'POST',
    path: `${BASE}/obs/use-church-hub`,
    permission: 'settings.edit',
  },
  { method: 'POST', path: `${BASE}/obs/restore`, permission: 'settings.edit' },
]

/**
 * Where OBS streams to, with OBS → Church Hub: the SRT URLs to copy into
 * OBS, their passphrase (the ingest key, made on first use) only for who
 * may change the settings.
 */
function ingestOf(port: number, canEdit: boolean) {
  const { local, lan } = ingestAddresses()
  const url = (address: string) =>
    canEdit
      ? srtCallerUrl(address, port, getIngestKey())
      : `srt://${address}:${port}`
  return { local: url(local), lan: lan ? url(lan) : null }
}

function configResponse(context: RequestContext | null) {
  const config = getStreamSourceConfig()
  const canEdit = holdsPermission(context, 'settings.edit')
  return Response.json({
    data: {
      ...config,
      ingest:
        config.source === 'obs-relay'
          ? ingestOf(config.ingestPort, canEdit)
          : null,
    },
  })
}

/** While a stream runs, its source stays as it started. */
function refuseWhileLive(): Response | null {
  if (!getStreamSession() && !isStreamStartInProgress()) return null
  return Response.json(
    { error: 'Stop the stream before changing where it comes from' },
    { status: 409 },
  )
}

/** A new port or key reaches an OBS set to stream to Church Hub. */
async function followInObs(): Promise<void> {
  try {
    await keepObsOnChurchHub()
  } catch (error) {
    logger.warning(
      `OBS kept the old ingest port or key: ${toErrorMessage(error)}`,
    )
  }
}

/**
 * Runs an OBS request; OBS's refusal goes back as a 502 with its reason,
 * an OBS older than 28 as a 409.
 */
async function obsAction(action: () => Promise<void>): Promise<Response> {
  try {
    await action()
    return Response.json({ data: await obsRelaySetup() })
  } catch (error) {
    logger.error(`OBS stream settings not changed: ${toErrorMessage(error)}`)
    const status = error instanceof ObsTooOldError ? 409 : 502
    return Response.json({ error: toErrorMessage(error) }, { status })
  }
}

async function route(
  req: Request,
  path: string,
  context: RequestContext | null,
): Promise<Response> {
  const key = `${req.method} ${path}`
  if (key === `GET ${BASE}/config`) return configResponse(context)
  if (key === `PUT ${BASE}/config`) {
    const refused = refuseWhileLive()
    if (refused) return refused
    const body = (await req
      .json()
      .catch(() => null)) as StreamSourceConfigUpdate
    try {
      updateStreamSourceConfig(body ?? {})
    } catch (error) {
      return Response.json({ error: toErrorMessage(error) }, { status: 400 })
    }
    clearStreamEngineError()
    clearStartError()
    if (body?.ingestPort !== undefined) await followInObs()
    return configResponse(context)
  }
  if (key === `POST ${BASE}/ingest-key`) {
    const refused = refuseWhileLive()
    if (refused) return refused
    renewIngestKey()
    await followInObs()
    return configResponse(context)
  }
  if (key === `GET ${BASE}/devices`) {
    return Response.json({ data: await listCaptureDevices() })
  }
  if (key === `GET ${BASE}/encoder`) {
    const encoder = await pickVideoEncoder()
    return Response.json({
      data: { encoder, hardware: encoder !== 'libx264' },
    })
  }
  if (key === `GET ${BASE}/status`) {
    return Response.json({
      data: {
        ...getStreamEngineStatus(),
        configuredSource: getStreamSourceConfig().source,
      },
    })
  }
  if (key === `GET ${BASE}/obs`) {
    return obsAction(async () => {})
  }
  if (key === `POST ${BASE}/obs/use-church-hub`) {
    return refuseWhileLive() ?? obsAction(pointObsToChurchHub)
  }
  return refuseWhileLive() ?? obsAction(restoreObsStreamService)
}

/** The Stream source routes (`/api/livestream/source/…`), or null for others. */
export async function handleStreamSourceRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  context: RequestContext | null,
): Promise<Response | null> {
  if (!url.pathname.startsWith(`${BASE}/`)) return null
  const refused = checkRoutePermission(
    req,
    url.pathname,
    STREAM_SOURCE_PERMISSIONS,
    checkPermission,
  )
  if (refused) return handleCors(req, refused)
  try {
    return handleCors(req, await route(req, url.pathname, context))
  } catch (error) {
    logger.error(
      `${req.method} ${url.pathname} failed: ${toErrorMessage(error)}`,
    )
    return handleCors(
      req,
      Response.json({ error: toErrorMessage(error) }, { status: 500 }),
    )
  }
}
