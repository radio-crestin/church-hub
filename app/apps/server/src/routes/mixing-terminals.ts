import { MIXING_TERMINAL_PERMISSIONS } from './mixing-terminals-permissions'
import { callerOf } from './mixingCaller'
import { isLocalhost } from '../middleware/auth'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import {
  MixingInputError,
  MixingPermissionError,
} from '../service/mixing/console/mixingErrors'
import { mixingLogger } from '../service/mixing/logger'
import {
  agentAvailability,
  answerQuestion,
  canChangeTerminalSettings,
  canRunShell,
  issueTerminalTicket,
  killTerminal,
  listTerminals,
  openPath,
  readTerminalSettings,
  requireShellRunner,
  requireWatcher,
  restartTerminal,
  SESSION_MODES,
  type SessionMode,
  saveDroppedFile,
  setSessionThinking,
  spawnTerminal,
  switchSessionMode,
  TERMINAL_AGENTS,
  type TerminalAgent,
  type TerminalCaller,
  TerminalError,
  terminalRegistry,
  upsertTerminalSettings,
} from '../service/mixing/terminals'
import { needsNewCode } from '../service/mixing/terminals/access/refuse'

type HandleCors = (req: Request, res: Response) => Response

const ID =
  /^\/api\/mixing\/terminals\/(t[a-z0-9]+)(?:\/(ticket|restart|files|mode|thinking|answer))?$/

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    throw new TerminalError('The body must be a JSON object')
  }
  return body as Record<string, unknown>
}

const isTextRecord = (value: unknown): value is Record<string, string> =>
  Boolean(value) &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.values(value as object).every((text) => typeof text === 'string')

const size = (value: unknown, fallback: number) => {
  const number = Math.round(Number(value))
  return Number.isFinite(number) ? Math.min(500, Math.max(2, number)) : fallback
}

/** The longest first message a new conversation takes. */
const PROMPT_MAX = 2000

/** POST /api/mixing/terminals: who runs, where, shown how, its first size and first message, whether it runs a Mix review, whether it only proposes and whether it starts only when none is open (an agent's permission mode is Settings › Mixing › AI agents'). */
async function spawnFrom(req: Request, caller: TerminalCaller) {
  const body = await readBody(req)
  const agent = body.agent as TerminalAgent
  if (!TERMINAL_AGENTS.includes(agent)) {
    throw new TerminalError(`agent is one of ${TERMINAL_AGENTS.join(', ')}`)
  }
  // An older client sends null, which chooses nothing.
  if (body.folder != null) {
    throw new TerminalError("A terminal always works in Church Hub's folder")
  }
  const mode = body.mode ?? 'conversation'
  if (!SESSION_MODES.includes(mode as SessionMode)) {
    throw new TerminalError(`mode is one of ${SESSION_MODES.join(', ')}`)
  }
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (prompt && (mode !== 'conversation' || agent === 'shell')) {
    throw new TerminalError('prompt starts an agent shown as a conversation')
  }
  if (body.mixReview === true && mode !== 'conversation') {
    throw new TerminalError('A Mix review starts as a conversation')
  }
  if (body.review === true && mode !== 'conversation') {
    throw new TerminalError('Approving each change needs a conversation')
  }
  if (prompt.length > PROMPT_MAX) {
    throw new TerminalError(`prompt is at most ${PROMPT_MAX} characters`)
  }
  return spawnTerminal(
    {
      agent,
      mode: mode as SessionMode,
      cols: size(body.cols, 100),
      rows: size(body.rows, 30),
      ...(prompt && { prompt }),
      mixReview: body.mixReview === true,
      review: body.review === true,
      onlyIfNone: body.onlyIfNone === true,
    },
    caller,
  )
}

const terminalCaller = (
  req: Request,
  context: RequestContext | null,
): TerminalCaller => ({
  ...callerOf(req, context, false),
  local: isLocalhost(req),
  ...(context?.openSignIn && { openSignIn: true }),
})

async function answer(
  req: Request,
  url: URL,
  context: RequestContext | null,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  const caller = terminalCaller(req, context)
  switch (route) {
    case 'GET /api/mixing/terminals':
      return Response.json({
        data: {
          terminals: listTerminals(caller),
          canRun: canRunShell(caller),
          otherDevices: readTerminalSettings().otherDevices,
          canChangeSettings: canChangeTerminalSettings(caller),
        },
      })
    case 'PUT /api/mixing/terminals/settings': {
      const { otherDevices } = await readBody(req)
      if (typeof otherDevices !== 'boolean') {
        throw new TerminalError('otherDevices is true or false')
      }
      return Response.json({
        data: upsertTerminalSettings({ otherDevices }, caller),
      })
    }
    case 'GET /api/mixing/terminals/agents':
      requireShellRunner(caller, 'Choosing an agent')
      return Response.json({ data: agentAvailability() })
    case 'POST /api/mixing/terminals':
      return Response.json(
        { data: await spawnFrom(req, caller) },
        { status: 201 },
      )
    case 'POST /api/mixing/terminals/open-path': {
      // The path opens on this computer's screen: only a request from it asks.
      if (!isLocalhost(req)) {
        return Response.json(
          { error: 'Paths open only on the computer the terminal runs on' },
          { status: 403 },
        )
      }
      const { path } = await readBody(req)
      return Response.json({ data: { result: await openPath(path, caller) } })
    }
  }
  const [, id, action] = url.pathname.match(ID) ?? []
  if (!id) return null
  if (!terminalRegistry.has(id))
    throw new TerminalError('No such terminal', 404)
  if (req.method === 'POST' && action === 'ticket') {
    requireWatcher(caller, 'Watching a terminal')
    const canInput = canRunShell(caller)
    return Response.json({
      data: { ticket: issueTerminalTicket(id, canInput), canInput },
    })
  }
  if (req.method === 'POST' && action === 'files') {
    const name = url.searchParams.get('name')
    if (!name) throw new TerminalError("name is the dropped file's name")
    return Response.json(
      { data: { path: await saveDroppedFile(id, name, req, caller) } },
      { status: 201 },
    )
  }
  if (req.method === 'POST' && action === 'restart') {
    return Response.json({ data: await restartTerminal(id, caller) })
  }
  if (req.method === 'POST' && action === 'mode') {
    const { mode } = await readBody(req)
    if (!SESSION_MODES.includes(mode as SessionMode)) {
      throw new TerminalError(`mode is one of ${SESSION_MODES.join(', ')}`)
    }
    return Response.json({
      data: await switchSessionMode(id, mode as SessionMode, caller),
    })
  }
  if (req.method === 'POST' && action === 'thinking') {
    const { level } = await readBody(req)
    return Response.json({ data: await setSessionThinking(id, level, caller) })
  }
  if (req.method === 'POST' && action === 'answer') {
    const { requestId, answers } = await readBody(req)
    if (typeof requestId !== 'string' || !isTextRecord(answers)) {
      throw new TerminalError(
        "requestId is the question's id and answers maps its text to the answer",
      )
    }
    answerQuestion(id, { requestId, answers }, caller)
    return Response.json({ data: { answered: true } })
  }
  if (req.method === 'DELETE' && !action) {
    killTerminal(id, caller)
    return new Response(null, { status: 204 })
  }
  return null
}

/**
 * Terminals in Mixing (AI Mixing's terminal commands): the list, starting
 * an agent or a shell, a viewer's ticket for /ws/terminal, restarting,
 * closing, showing an agent's session as a conversation or its terminal,
 * saving a file dropped on one, and opening a path a terminal printed. What a terminal prints or
 * is sent is never logged.
 */
export async function handleMixingTerminalRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  context: RequestContext | null,
): Promise<Response | null> {
  if (!url.pathname.startsWith('/api/mixing/terminals')) return null
  const refused = checkRoutePermission(
    req,
    url.pathname,
    MIXING_TERMINAL_PERMISSIONS,
    checkPermission,
  )
  if (refused) return handleCors(req, refused)
  try {
    const response = await answer(req, url, context)
    return handleCors(
      req,
      response ?? Response.json({ error: 'Not found' }, { status: 404 }),
    )
  } catch (error) {
    const status =
      error instanceof TerminalError
        ? error.status
        : error instanceof MixingPermissionError
          ? 403
          : error instanceof MixingInputError
            ? 400
            : 500
    if (status === 500) {
      mixingLogger.error('Terminal request failed', {
        route: url.pathname,
        error: String(error),
      })
    }
    const message = error instanceof Error ? error.message : String(error)
    // Said by the app in the person's language.
    const code =
      status === 403 && needsNewCode(terminalCaller(req, context))
        ? 'new_code_needed'
        : undefined
    return handleCors(req, Response.json({ error: message, code }, { status }))
  }
}
