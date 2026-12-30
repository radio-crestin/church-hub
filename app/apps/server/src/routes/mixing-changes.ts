import { parseChangeFilter } from './mixing-change-filter'
import { refuseSetup } from './mixing-setting-access'
import type { CheckPermission } from '../middleware/route-permissions'
import {
  applyTracked,
  getAppliedGroup,
  getChange,
  getPreacherChannel,
  listChanges,
  type MixChange,
  MixingInputError,
  parseMixValues,
  safetyLimits,
  setPreacherChannel,
  type TrackedSource,
  type UndoResult,
  undoChange,
  undoGroup,
} from '../service/mixing'
import { broadcastWriteForTest } from '../service/mixing/broadcast/test/broadcastWriteForTest'
import { dropFeedForTest } from '../service/mixing/broadcast/test/dropFeedForTest'
import { aiSetWaitMs } from '../service/mixing/changes/guard/automationWrites'
import { killEngineForTest } from '../service/mixing/hostfx/engine/killEngineForTest'
import type { ToolCaller } from '../service/mixing/mcp/types'
import { setCardRate } from '../service/mixing/obs/hold/cardClock'
import { pretendLate } from '../service/mixing/obs/hold/cardLateness'
import { look } from '../service/mixing/obs/hold/watchSounds'
import { CALM_MS } from '../service/mixing/obs/sound/applyWaiting'
import { forgetSoundsForTest } from '../service/mixing/obs/test/forgetSoundsForTest'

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

/** /api/mixing changes, undo and the safety limits. */
export async function answerMixingChanges(
  req: Request,
  url: URL,
  { userId, agent }: ToolCaller,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  const options = async () => {
    const { force, confirmRemoval } = await readBody(req)
    return {
      force: force === true,
      confirmRemoval: confirmRemoval === true,
      userId,
      agent,
    }
  }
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
    case 'GET /api/mixing/safety':
      return Response.json({ data: safety() })
    case 'PUT /api/mixing/safety':
      setPreacherChannel(parsePreacherChannel(await readBody(req)))
      return Response.json({ data: safety() })
    case 'GET /api/mixing/test/agent-write-window':
      return MIXING_TEST_HOOKS
        ? Response.json({ data: { waitMs: aiSetWaitMs() } })
        : null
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
      await dropFeedForTest()
      return Response.json({ data: { dropped: true } })
    }
    case 'POST /api/mixing/test/obs-sound-look': {
      if (!MIXING_TEST_HOOKS) return null
      const { fresh, lateMs, cardPpm } = (await readBody(req)) as {
        fresh?: boolean
        lateMs?: number | null
        cardPpm?: number | null
      }
      if (fresh) forgetSoundsForTest()
      if (cardPpm !== undefined) setCardRate(cardPpm ?? undefined)
      if (lateMs !== undefined) pretendLate(lateMs)
      const card = await look(Date.now() + CALM_MS)
      return Response.json({ data: { looked: true, card } })
    }
    default:
      return null
  }
}
