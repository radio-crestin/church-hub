import type { FetchServer } from '../http/fetchServer'
import type { CheckPermission } from '../middleware/route-permissions'
import {
  clearTemporaryContent,
  getPresentationState,
  presentTemporaryScreenShare,
} from '../service/presentation'
import { linkBehind } from '../service/remote-access/linkSockets'
import {
  acceptFrame,
  checkIngestToken,
  endScreenShareSession,
  isScreenShareActive,
  isShareReplaced,
  openMjpegStream,
  startScreenShareSession,
} from '../service/screen-share'
import { inBandViewer } from '../service/screen-share/inBandViewer'
import { createLogger } from '../utils/logger'
import { isRequestUnencrypted } from '../utils/request-peer'
import { broadcastPresentationState, type WebSocketData } from '../websocket'

const logger = createLogger('screen-share')

type HandleCors = (req: Request, res: Response) => Response

/** A 4K frame as JPEG is well under this; more is not a frame. */
const MAX_FRAME_BYTES = 8 * 1024 * 1024

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function upgrade(
  req: Request,
  server: FetchServer,
  role: 'ingest' | 'viewer',
  data: Pick<WebSocketData, 'screenShareVideo' | 'inBand' | 'guest'>,
): Response | typeof SOCKET_UPGRADED {
  const upgraded = server.upgrade(req, {
    data: {
      clientId: '',
      link: linkBehind(req),
      screenShare: role,
      ...data,
    },
  })
  return upgraded
    ? SOCKET_UPGRADED
    : json({ error: 'WebSocket upgrade expected' }, 400)
}

/** Takes the share off the screens if it is what they show. */
function clearScreenShareContent() {
  if (getPresentationState().temporaryContent?.type !== 'screen_share') return
  broadcastPresentationState(clearTemporaryContent())
}

/** Bun took the request over as a websocket: the fetch handler returns nothing. */
export const SOCKET_UPGRADED = 'socket-upgraded'

export async function handleScreenShareRoutes(
  req: Request,
  url: URL,
  server: FetchServer,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
): Promise<Response | typeof SOCKET_UPGRADED | null> {
  if (!url.pathname.startsWith('/api/screen-share/')) return null

  // GET /api/screen-share/ingest?token=&video= - The sharer's stream socket
  // (H.264, or JPEG only with video=0: a sharer with no H.264 encoder)
  if (req.method === 'GET' && url.pathname === '/api/screen-share/ingest') {
    const result = checkIngestToken(url.searchParams.get('token'))
    if (result === 'no_session') {
      return handleCors(req, json({ error: 'No screen share running' }, 409))
    }
    if (result === 'bad_token') {
      logger.warning('Stream refused: wrong ingest token')
      return handleCors(req, json({ error: 'Invalid screen share token' }, 403))
    }
    const sendsVideo = url.searchParams.get('video') !== '0'
    return upgrade(req, server, 'ingest', { screenShareVideo: sendsVideo })
  }

  // GET /api/screen-share/stream - A screen's stream socket (H.264 for WebCodecs)
  if (req.method === 'GET' && url.pathname === '/api/screen-share/stream') {
    const permError = checkPermission('displays.view')
    if (permError) return permError
    if (!isScreenShareActive()) {
      return handleCors(req, json({ error: 'No screen share running' }, 404))
    }
    return upgrade(req, server, 'viewer', {
      inBand: inBandViewer(url),
      guest: isRequestUnencrypted(req),
    })
  }

  // POST /api/screen-share/start - Start a share (on the screens from its first frame), get the ingest token
  if (req.method === 'POST' && url.pathname === '/api/screen-share/start') {
    const permError = checkPermission('control_room.control')
    if (permError) return permError
    const body = (await req.json().catch(() => ({}))) as {
      scheduleId?: number
      scheduleItemIndex?: number
    }
    const token = startScreenShareSession({
      onFirstFrame: () =>
        broadcastPresentationState(
          presentTemporaryScreenShare({
            scheduleId: body.scheduleId,
            scheduleItemIndex: body.scheduleItemIndex,
          }),
        ),
      onStale: clearScreenShareContent,
    })
    return handleCors(req, json({ data: { token } }))
  }

  // POST /api/screen-share/stop - End the share and take it off the screens
  if (req.method === 'POST' && url.pathname === '/api/screen-share/stop') {
    const permError = checkPermission('control_room.control')
    if (permError) return permError
    endScreenShareSession()
    clearScreenShareContent()
    return handleCors(req, json({ data: getPresentationState() }))
  }

  // POST /api/screen-share/frame - One JPEG frame from the sharer
  if (req.method === 'POST' && url.pathname === '/api/screen-share/frame') {
    // Other content replaced the share on the screens: the sharer stops.
    if (isShareReplaced()) endScreenShareSession()
    const jpeg = new Uint8Array(await req.arrayBuffer())
    if (jpeg.byteLength === 0 || jpeg.byteLength > MAX_FRAME_BYTES) {
      return handleCors(req, json({ error: 'Invalid frame size' }, 413))
    }
    const result = acceptFrame(req.headers.get('X-Screen-Share-Token'), jpeg)
    if (result === 'no_session') {
      return handleCors(req, json({ error: 'No screen share running' }, 409))
    }
    if (result === 'bad_token') {
      logger.warning('Frame refused: wrong ingest token')
      return handleCors(req, json({ error: 'Invalid screen share token' }, 403))
    }
    return handleCors(req, new Response(null, { status: 204 }))
  }

  // GET /api/screen-share/stream.mjpg - The share as an MJPEG stream for <img>
  if (
    req.method === 'GET' &&
    url.pathname === '/api/screen-share/stream.mjpg'
  ) {
    const permError = checkPermission('displays.view')
    if (permError) return permError
    if (!isScreenShareActive()) {
      return handleCors(req, json({ error: 'No screen share running' }, 404))
    }
    return handleCors(
      req,
      openMjpegStream({ guest: isRequestUnencrypted(req) }),
    )
  }

  return null
}
