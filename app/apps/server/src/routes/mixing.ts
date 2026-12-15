import { answerMixingChanges } from './mixing-changes'
import { MIXING_PERMISSIONS } from './mixing-permissions'
import { isConfirmed, refuseSettings } from './mixing-setting-access'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import {
  applyTracked,
  type ConsoleAddress,
  type ConsoleKind,
  connectConsole,
  DEMO_CONSOLE,
  disconnectConsole,
  discoverConsoles,
  forgetConsole,
  getMixingStatus,
  MixingInputError,
  MixingNotConnectedError,
  parseMixValues,
  readConsoleSettings,
  readMixState,
  saveConsole,
} from '../service/mixing'
import { mixingLogger } from '../service/mixing/logger'

type HandleCors = (req: Request, res: Response) => Response

const KINDS: ConsoleKind[] = ['x32', 'xair', 'practice']
const DEFAULT_PORTS: Record<ConsoleKind, number> = {
  x32: 10023,
  xair: 10024,
  practice: 0,
}

/** A connect request's console; throws MixingInputError on anything else. */
function parseConsoleAddress(body: unknown): ConsoleAddress {
  const raw = (body ?? {}) as Record<string, unknown>
  const kind = raw.kind as ConsoleKind
  if (!KINDS.includes(kind)) {
    throw new MixingInputError('`kind` must be x32, xair or practice')
  }
  if (kind === 'practice') return DEMO_CONSOLE
  const host = typeof raw.host === 'string' ? raw.host.trim() : ''
  if (!host) throw new MixingInputError('`host` is the mixer’s IP address')
  const port = raw.port === undefined ? DEFAULT_PORTS[kind] : Number(raw.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new MixingInputError('`port` must be a UDP port (1-65535)')
  }
  return { kind, host, port }
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    throw new MixingInputError('The body must be JSON')
  }
}

async function answer(
  req: Request,
  url: URL,
  userId: number | null,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  switch (route) {
    case 'GET /api/mixing/status':
      return Response.json({ data: getMixingStatus() })
    case 'GET /api/mixing/state':
      return Response.json({ data: readMixState() })
    case 'GET /api/mixing/settings': {
      const prefix = url.searchParams.get('prefix') ?? ''
      return Response.json({ data: await readConsoleSettings(prefix) })
    }
    case 'POST /api/mixing/apply': {
      // A person's change: logged, and locked from automation until resumed.
      const body = await readJson(req)
      const changes = parseMixValues(body)
      const refused = refuseSettings(
        changes,
        checkPermission,
        isConfirmed(body),
      )
      if (refused) return refused
      const result = await applyTracked({
        changes,
        source: 'operator',
        reason: null,
        userId,
      })
      return Response.json(
        { data: result },
        { status: result.failed ? 502 : 200 },
      )
    }
    case 'POST /api/mixing/discover': {
      const body = (await readJson(req).catch(() => ({}))) as {
        host?: unknown
        port?: unknown
      }
      const host = typeof body.host === 'string' ? body.host.trim() : undefined
      const port = body.port === undefined ? undefined : Number(body.port)
      return Response.json({ data: await discoverConsoles({ host, port }) })
    }
    case 'POST /api/mixing/connect': {
      const address = parseConsoleAddress(await readJson(req))
      saveConsole(address)
      return Response.json({ data: await connectConsole(address) })
    }
    case 'POST /api/mixing/disconnect':
      forgetConsole()
      return Response.json({ data: await disconnectConsole() })
    default:
      return answerMixingChanges(req, url, userId, checkPermission)
  }
}

function errorStatus(error: unknown): number {
  if (error instanceof MixingInputError) return 400
  if (error instanceof MixingNotConnectedError) return 409
  return 500
}

/** /api/mixing: the console's connection, its strips, typed mix changes (no raw OSC from clients), the change log, undo and the operator's locks. */
export async function handleMixingRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  userId: number | null,
): Promise<Response | null> {
  if (!url.pathname.startsWith('/api/mixing/')) return null
  const refused = checkRoutePermission(
    req,
    url.pathname,
    MIXING_PERMISSIONS,
    checkPermission,
  )
  if (refused) return refused
  try {
    const response = await answer(req, url, userId, checkPermission)
    return response && handleCors(req, response)
  } catch (error) {
    const status = errorStatus(error)
    if (status === 500) {
      mixingLogger.error('Mixing request failed', {
        route: url.pathname,
        error: String(error),
      })
    }
    const message = error instanceof Error ? error.message : String(error)
    return handleCors(req, Response.json({ error: message }, { status }))
  }
}
