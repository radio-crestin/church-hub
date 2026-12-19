import { answerMixingChanges } from './mixing-changes'
import { answerMixingConsoleSnapshots } from './mixing-console-snapshots'
import { answerMixingConsoles, parseConsoleAddress } from './mixing-consoles'
import { answerMixingEquipment } from './mixing-equipment'
import { answerMixingListen } from './mixing-listen'
import { answerMixingLocators } from './mixing-locators'
import { answerMixingMeasureTest } from './mixing-measure-test'
import { answerMixingMeters } from './mixing-meters'
import { answerMixingMixers } from './mixing-mixers'
import { answerMixingMoments } from './mixing-moments'
import { MIXING_PERMISSIONS } from './mixing-permissions'
import { answerMixingRecordingTest } from './mixing-recording-test'
import { answerMixingRouting } from './mixing-routing'
import { answerMixingScenes } from './mixing-scenes'
import { refuseSetup } from './mixing-setting-access'
import { answerMixingWatch } from './mixing-watch'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import {
  applyTracked,
  discoverConsoles,
  getMixingStatus,
  MixingConflictError,
  MixingInputError,
  MixingNotConnectedError,
  MixingNotFoundError,
  MixingTooLargeError,
  parseMixValues,
  parseTargetKey,
  readMixState,
  readTargetParams,
  type TrackedApply,
} from '../service/mixing'
import { mixingErrorBody } from '../service/mixing/console/mixingErrorBody'
import { readConsoleSection } from '../service/mixing/console/readConsoleSection'
import { mixingLogger } from '../service/mixing/logger'
import {
  connectMixer,
  disconnectMixer,
  listParameters,
} from '../service/mixing/tools'

type HandleCors = (req: Request, res: Response) => Response

/** A drag's gesture from an apply request: `{ id, end }`. */
function parseGesture(body: unknown): TrackedApply['gesture'] {
  const raw = (body as { gesture?: unknown } | null)?.gesture
  if (raw === undefined) return undefined
  const { id, end } = (raw ?? {}) as { id?: unknown; end?: unknown }
  if (typeof id !== 'string' || id === '' || typeof end !== 'boolean') {
    throw new MixingInputError('`gesture` is { id: text, end: true or false }')
  }
  return { id, end }
}

function targetOf(url: URL) {
  const key = url.searchParams.get('target')
  if (!key) throw new MixingInputError('`target` is a target key: channel:3')
  return parseTargetKey(key)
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
    case 'GET /api/mixing/params':
      // The console's own parameters are read by section (routing, -prefs).
      return Response.json({
        data:
          url.searchParams.get('target') === 'console'
            ? await readConsoleSection(url.searchParams.getAll('section'))
            : await readTargetParams(targetOf(url)),
      })
    case 'GET /api/mixing/parameters':
      return Response.json({
        data: listParameters(url.searchParams.get('section') ?? undefined),
      })
    case 'POST /api/mixing/apply': {
      // A person's change: logged, and locked from automation until resumed.
      const body = await readJson(req)
      const changes = parseMixValues(body)
      const refused = refuseSetup(changes, checkPermission)
      if (refused) return refused
      const result = await applyTracked({
        changes,
        source: 'operator',
        reason: null,
        userId,
        gesture: parseGesture(body),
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
      const body = await readJson(req)
      const address = parseConsoleAddress(body)
      const name = (body as { name?: unknown }).name
      return Response.json({
        data: await connectMixer({
          ...address,
          name: typeof name === 'string' ? name : undefined,
        }),
      })
    }
    case 'POST /api/mixing/disconnect':
      return Response.json({ data: await disconnectMixer() })
    default:
      return (
        (await answerMixingConsoles(req, url, () => readJson(req))) ??
        (await answerMixingConsoleSnapshots(
          req,
          url,
          () => readJson(req),
          userId,
        )) ??
        (await answerMixingScenes(req, url, userId, checkPermission)) ??
        (await answerMixingMixers(req, url, userId)) ??
        (await answerMixingLocators(req, url)) ??
        (await answerMixingMoments(req, url, userId, checkPermission)) ??
        (await answerMixingWatch(req, url)) ??
        (await answerMixingRouting(req, url)) ??
        (await answerMixingMeters(req, url, () => readJson(req))) ??
        (await answerMixingEquipment(req, url)) ??
        (await answerMixingListen(req, url, () => readJson(req), userId)) ??
        (await answerMixingChanges(req, url, userId, checkPermission)) ??
        (await answerMixingRecordingTest(req, url)) ??
        answerMixingMeasureTest(req, url, userId)
      )
  }
}

function errorStatus(error: unknown): number {
  if (error instanceof MixingInputError) return 400
  if (error instanceof MixingNotFoundError) return 404
  if (error instanceof MixingNotConnectedError) return 409
  if (error instanceof MixingConflictError) return 409
  if (error instanceof MixingTooLargeError) return 413
  return 500
}

/** /api/mixing: the console's connection and saved consoles, its strips and parameters, typed mix changes (no raw OSC from clients), the change log, undo and the operator's locks. */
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
    return handleCors(req, Response.json(mixingErrorBody(error), { status }))
  }
}
