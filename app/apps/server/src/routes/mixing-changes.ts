import { parseChangeFilter } from './mixing-change-filter'
import { refuseSetup } from './mixing-setting-access'
import type { CheckPermission } from '../middleware/route-permissions'
import {
  applyTracked,
  getAppliedGroup,
  getChange,
  getPreacherChannel,
  listChanges,
  listLocks,
  type MixChange,
  MixingInputError,
  parseMixValues,
  resumeLocks,
  safetyLimits,
  setPreacherChannel,
  type TrackedSource,
  type UndoResult,
  undoChange,
  undoGroup,
} from '../service/mixing'
import { broadcastWriteForTest } from '../service/mixing/broadcast/test/broadcastWriteForTest'
import { dropFeedForTest } from '../service/mixing/broadcast/test/dropFeedForTest'
import { killEngineForTest } from '../service/mixing/hostfx/engine/killEngineForTest'

const MAX_PAGE = 200
const DEFAULT_PAGE = 50
const SOURCES: TrackedSource[] = ['operator', 'automation', 'undo', 'ai']

/** Test servers only: lets the e2e specs write as automation or the assistant. */
export const MIXING_TEST_HOOKS =
  process.env.CHURCH_HUB_TEST_MIXING_HOOKS === 'true'

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text()
  if (!text) return {}
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new MixingInputError('The body must be JSON')
  }
}

function pageOf(url: URL) {
  const limit = Number(url.searchParams.get('limit') ?? DEFAULT_PAGE)
  const before = url.searchParams.get('before')
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE) {
    throw new MixingInputError(`\`limit\` must be 1-${MAX_PAGE}`)
  }
  if (before !== null && !Number.isInteger(Number(before))) {
    throw new MixingInputError('`before` must be a change id')
  }
  return listChanges({
    ...parseChangeFilter(url),
    limit,
    before: before === null ? undefined : Number(before),
  })
}

/** 404 when there was nothing to undo, 409 when nothing could be undone. */
function undoAnswer(result: UndoResult | null): Response {
  if (!result)
    return Response.json({ error: 'No such change' }, { status: 404 })
  const refusedAll = result.undone.length === 0 && result.refused.length > 0
  const status = result.failed ? 502 : refusedAll ? 409 : 200
  return Response.json({ data: result }, { status })
}

function parseResume(body: Record<string, unknown>): string[] | 'all' {
  if (body.all === true) return 'all'
  const { keys } = body
  if (
    Array.isArray(keys) &&
    keys.length > 0 &&
    keys.every((key) => typeof key === 'string')
  ) {
    return keys as string[]
  }
  throw new MixingInputError('Resume `{ all: true }` or `{ keys: [...] }`')
}

function parsePreacherChannel(body: Record<string, unknown>): number | null {
  const channel = body.preacherChannel
  if (channel === null) return null
  if (typeof channel === 'number' && Number.isInteger(channel) && channel > 0) {
    return channel
  }
  throw new MixingInputError('`preacherChannel` is a channel number or null')
}

const safety = () => ({
  preacherChannel: getPreacherChannel(),
  limits: {
    maxLevelStepDb: safetyLimits.MAX_LEVEL_STEP_DB,
    offDb: safetyLimits.OFF_DB,
    rateWindowMs: safetyLimits.RATE_WINDOW_MS,
    maxWritesPerParameter: safetyLimits.MAX_WRITES_PER_PARAMETER,
    minAiSetIntervalMs: safetyLimits.MIN_AI_SET_INTERVAL_MS,
  },
})

async function applyAsTest(req: Request, userId: number | null) {
  const body = await readBody(req)
  const source = body.source as TrackedSource
  if (!SOURCES.includes(source)) throw new MixingInputError('Unknown `source`')
  const result = await applyTracked({
    changes: parseMixValues(body),
    source,
    reason: typeof body.reason === 'string' ? body.reason : null,
    groupId: typeof body.groupId === 'string' ? body.groupId : undefined,
    userRule: body.userRule === true,
    userId,
  })
  return Response.json({ data: result }, { status: result.failed ? 502 : 200 })
}

/** /api/mixing changes, undo, the operator's locks and the safety limits. */
export async function answerMixingChanges(
  req: Request,
  url: URL,
  userId: number | null,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  const options = async () => ({
    force: (await readBody(req)).force === true,
    userId,
  })
  // An undo writes back what the changes replaced: it needs what writing them needs.
  const refuseUndo = (changes: MixChange[]) =>
    refuseSetup(
      changes.map(({ change }) => change),
      checkPermission,
    )
  const undoOne = /^POST \/api\/mixing\/changes\/(\d+)\/undo$/.exec(route)
  if (undoOne) {
    const id = Number(undoOne[1])
    const change = getChange(id)
    const refused = refuseUndo(change ? [change] : [])
    if (refused) return refused
    return undoAnswer(await undoChange(id, await options()))
  }
  const undoSet = /^POST \/api\/mixing\/changes\/groups\/([\w-]+)\/undo$/.exec(
    route,
  )
  if (undoSet?.[1]) {
    const refused = refuseUndo(getAppliedGroup(undoSet[1]))
    if (refused) return refused
    return undoAnswer(await undoGroup(undoSet[1], await options()))
  }
  switch (route) {
    case 'GET /api/mixing/changes':
      return Response.json({ data: pageOf(url) })
    case 'GET /api/mixing/locks':
      return Response.json({ data: listLocks() })
    case 'POST /api/mixing/locks/resume':
      return Response.json({
        data: { resumed: resumeLocks(parseResume(await readBody(req))) },
      })
    case 'GET /api/mixing/safety':
      return Response.json({ data: safety() })
    case 'PUT /api/mixing/safety':
      setPreacherChannel(parsePreacherChannel(await readBody(req)))
      return Response.json({ data: safety() })
    case 'POST /api/mixing/test/apply-tracked':
      return MIXING_TEST_HOOKS ? applyAsTest(req, userId) : null
    case 'POST /api/mixing/test/hostfx-engine-exit': {
      if (!MIXING_TEST_HOOKS) return null
      const { failRestarts } = await readBody(req)
      killEngineForTest(
        Number.isInteger(failRestarts) ? Number(failRestarts) : 0,
      )
      return Response.json({ data: { exited: true } })
    }
    case 'POST /api/mixing/test/broadcast-write': {
      if (!MIXING_TEST_HOOKS) return null
      const result = await broadcastWriteForTest(await readBody(req), userId)
      return Response.json({ data: result })
    }
    case 'POST /api/mixing/test/broadcast-feed-drop': {
      if (!MIXING_TEST_HOOKS) return null
      await dropFeedForTest((await readBody(req)).feed)
      return Response.json({ data: { dropped: true } })
    }
    default:
      return null
  }
}
