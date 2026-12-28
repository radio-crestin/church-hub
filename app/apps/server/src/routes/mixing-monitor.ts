import { SOCKET_UPGRADED } from './screen-share'
import type { FetchServer } from '../http/fetchServer'
import type { CheckPermission } from '../middleware/route-permissions'
import { monitorStatus } from '../service/mixing/monitor/routing/monitorStatus'
import { monitorStreamsStatus } from '../service/mixing/monitor/stream/monitorStreamsStatus'
import { partOfMixKey } from '../service/mixing/monitor/virtual/virtualMixKey'
import { virtualMonitor } from '../service/mixing/monitor/virtual/virtualMonitor'
import { getActiveConsole } from '../service/mixing/tools/getActiveConsole'

type HandleCors = (req: Request, res: Response) => Response

const MIX_KEY =
  /^(main|solo|bus-\d{1,2}|broadcast(:(group|fx|channel):.{1,200})?)$/

/**
 * /api/mixing/monitor: the mixes Monitor audio can stream (where each is on
 * USB, the solo loop) and who listens; /api/mixing/monitor/stream: a
 * listener's socket for one mix, or for the virtual mixer or one part of it (JSON `start`, then binary Opus packets).
 */
export async function handleMixingMonitorRoutes(
  req: Request,
  url: URL,
  server: FetchServer,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
): Promise<Response | typeof SOCKET_UPGRADED | null> {
  if (!url.pathname.startsWith('/api/mixing/monitor') || req.method !== 'GET')
    return null
  const permError = checkPermission('mixing.view')
  if (permError) return permError

  if (url.pathname === '/api/mixing/monitor') {
    // The virtual mixer is heard with no console too.
    const ofConsole = getActiveConsole().console
      ? await monitorStatus()
      : { consoleId: null, routings: [] }
    return handleCors(
      req,
      Response.json({
        data: {
          ...ofConsole,
          virtual: virtualMonitor(),
          streams: monitorStreamsStatus(),
        },
      }),
    )
  }

  if (url.pathname === '/api/mixing/monitor/stream') {
    const mixKey = url.searchParams.get('mix') ?? ''
    if (!MIX_KEY.test(mixKey)) {
      return handleCors(
        req,
        Response.json(
          {
            error:
              '`mix` is main, solo, bus-N, broadcast or broadcast:<group|fx|channel>:<name>',
          },
          { status: 400 },
        ),
      )
    }
    // One microphone alone is heard before its fader and mute, off the air too: for who runs the mixer.
    if (partOfMixKey(mixKey)?.kind === 'channel') {
      const denied = checkPermission('mixing.control')
      if (denied) return denied
    }
    // Always the console's own sound card: a viewer never opens another input of this computer (its microphone).
    if (url.searchParams.has('device')) {
      return handleCors(
        req,
        Response.json(
          {
            error:
              "`device` can't be named: the stream always uses the console's own sound card",
          },
          { status: 400 },
        ),
      )
    }
    const upgraded = server.upgrade(req, {
      data: { clientId: '', monitor: { mixKey } },
    })
    return upgraded
      ? SOCKET_UPGRADED
      : handleCors(
          req,
          Response.json(
            { error: 'WebSocket upgrade expected' },
            { status: 400 },
          ),
        )
  }
  return null
}
