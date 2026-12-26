import {
  numberParam,
  parseFlag,
  parseMixer,
  parseMixerAutomation,
  parseTypes,
  parseValues,
} from './automations-input'
import {
  AUTOMATIONS_PERMISSIONS,
  ITEM_PATH,
  MIXER_AUTOMATION_PATH,
  UNDO_PATH,
} from './automations-permissions'
import { readBody } from './mixing-request'
import { errorStatus } from './mixingErrorStatus'
import { holdsPermission } from '../middleware/permissions'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import {
  type Access,
  endTry,
  gateState,
  inTurn,
  listAutomations,
  listRuns,
  pausableTypes,
  pauseAutomations,
  previewValues,
  readMixerAutomation,
  removeMixerAutomation,
  runningTry,
  saveMixerAutomation,
  startTry,
  switchAutomation,
  undoRun,
} from '../service/automations'
import { automationsLogger } from '../service/automations/logger'
import { MixingConflictError, MixingNotFoundError } from '../service/mixing'
import { mixingErrorBody } from '../service/mixing/console/mixingErrorBody'
import { MixingPermissionError } from '../service/mixing/console/mixingErrors'

type HandleCors = (req: Request, res: Response) => Response

const PAGE = '/api/automations'
const RUNS_PER_PAGE = 50
const MAX_RUNS_PER_PAGE = 200

/** The try going on now, as the page counts it down. */
function tryingNow() {
  const tried = runningTry()
  return tried && { mixer: tried.mixer, endsAt: tried.endsAt }
}

const state = async (access: Access) => ({
  items: await listAutomations(access),
  paused: gateState().paused,
  canPause: pausableTypes(access),
  trying: access.may('mixing.view') ? tryingNow() : null,
})

function savedAutomation(id: number) {
  const saved = readMixerAutomation(id)
  if (!saved) throw new MixingNotFoundError('No such automation')
  return saved
}

function keyIn(raw: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    throw new MixingNotFoundError('No such automation')
  }
}

/** The answers of one address with an id in it; null for any other. */
async function answerOne(
  req: Request,
  { pathname }: URL,
  access: Access,
  userId: number | null,
): Promise<unknown> {
  const key = ITEM_PATH.exec(pathname)?.[1]
  if (key !== undefined) {
    const enabled = parseFlag(await readBody(req), 'enabled')
    const done = await switchAutomation(keyIn(key), enabled, access)
    if (done === 'missing') throw new MixingNotFoundError('No such automation')
    if (done === 'forbidden') {
      throw new MixingPermissionError('You may not change this automation')
    }
    return state(access)
  }
  const mixerId = MIXER_AUTOMATION_PATH.exec(pathname)?.[1]
  if (mixerId !== undefined) {
    const saved = savedAutomation(Number(mixerId))
    if (req.method === 'DELETE') {
      return { removed: removeMixerAutomation(saved.id) }
    }
    const input = parseMixerAutomation(await readBody(req), saved)
    return saveMixerAutomation(input, saved.id)
  }
  const runId = UNDO_PATH.exec(pathname)?.[1]
  if (runId !== undefined) {
    const undone = await undoRun(Number(runId), userId)
    if (!undone) throw new MixingConflictError('Nothing to undo')
    return undone
  }
  return null
}

async function answer(
  req: Request,
  url: URL,
  access: Access,
  userId: number | null,
): Promise<unknown> {
  switch (`${req.method} ${url.pathname}`) {
    case `GET ${PAGE}`:
      return state(access)
    case `GET ${PAGE}/gate`:
      return gateState()
    case `GET ${PAGE}/runs`: {
      const limit = numberParam(url, 'limit') ?? RUNS_PER_PAGE
      return listRuns(
        access,
        Math.min(Math.max(limit, 1), MAX_RUNS_PER_PAGE),
        numberParam(url, 'before'),
      )
    }
    case `PUT ${PAGE}/paused`: {
      const body = await readBody(req)
      if (
        !pauseAutomations(parseTypes(body), parseFlag(body, 'paused'), access)
      ) {
        throw new MixingPermissionError('You may not pause these automations')
      }
      return state(access)
    }
    case `POST ${PAGE}/mixer`:
      return saveMixerAutomation(
        parseMixerAutomation(await readBody(req), null),
        null,
      )
    case `POST ${PAGE}/mixer/preview`: {
      const body = await readBody(req)
      return previewValues(parseMixer(body.mixer), parseValues(body))
    }
    case `POST ${PAGE}/mixer/try`: {
      const body = await readBody(req)
      return startTry(parseMixer(body.mixer), parseValues(body), userId)
    }
    case `DELETE ${PAGE}/mixer/try`:
      await inTurn(endTry)
      return { ended: true }
    default:
      return answerOne(req, url, access, userId)
  }
}

/**
 * An agent looks and previews only: what it saved here would move the mixer
 * later as the church's own rule, past the limits an agent mixes within.
 */
const isForPeople = (req: Request, url: URL) =>
  req.method !== 'GET' && url.pathname !== `${PAGE}/mixer/preview`

/** /api/automations: everything Church Hub does by itself, what it did, and the mixer's automations. */
export async function handleAutomationRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  context: RequestContext | null,
  here: boolean,
): Promise<Response | null> {
  if (url.pathname !== PAGE && !url.pathname.startsWith(`${PAGE}/`)) return null
  const refused = checkRoutePermission(
    req,
    url.pathname,
    AUTOMATIONS_PERMISSIONS,
    checkPermission,
  )
  if (refused) return refused
  const access: Access = {
    may: (permission) => holdsPermission(context, permission),
    here,
  }
  try {
    if (context?.agent && isForPeople(req, url)) {
      throw new MixingPermissionError('Only a person changes automations')
    }
    const data = await answer(req, url, access, context?.userId ?? null)
    return data === null ? null : handleCors(req, Response.json({ data }))
  } catch (error) {
    const status = errorStatus(error)
    if (status === 500) {
      automationsLogger.error(`${req.method} ${url.pathname} failed: ${error}`)
    }
    return handleCors(req, Response.json(mixingErrorBody(error), { status }))
  }
}
