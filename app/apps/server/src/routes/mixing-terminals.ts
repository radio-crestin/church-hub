import { MIXING_TERMINAL_PERMISSIONS } from './mixing-terminals-permissions'
import { callerOf } from './mixingCaller'
import { isLocalhost } from '../middleware/auth'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import { MixingPermissionError } from '../service/mixing/console/mixingErrors'
import { mixingLogger } from '../service/mixing/logger'
import type { ToolCaller } from '../service/mixing/mcp/types'
import {
  AGENT_PERMISSION_MODES,
  type AgentPermissionMode,
  agentAvailability,
  canRunShell,
  issueTerminalTicket,
  killTerminal,
  listTerminals,
  openPath,
  restartTerminal,
  spawnTerminal,
  TERMINAL_AGENTS,
  type TerminalAgent,
  TerminalError,
  terminalRegistry,
} from '../service/mixing/terminals'

type HandleCors = (req: Request, res: Response) => Response

const ID = /^\/api\/mixing\/terminals\/(t[a-z0-9]+)(?:\/(ticket|restart))?$/

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    throw new TerminalError('The body must be a JSON object')
  }
  return body as Record<string, unknown>
}

const size = (value: unknown, fallback: number) => {
  const number = Math.round(Number(value))
  return Number.isFinite(number) ? Math.min(500, Math.max(2, number)) : fallback
}

/** POST /api/mixing/terminals: who runs, where, how much it may do, and its first size. */
async function spawnFrom(req: Request, caller: ToolCaller) {
  const body = await readBody(req)
  const agent = body.agent as TerminalAgent
  if (!TERMINAL_AGENTS.includes(agent)) {
    throw new TerminalError(`agent is one of ${TERMINAL_AGENTS.join(', ')}`)
  }
  const permissions = (body.permissions ?? 'edits') as AgentPermissionMode
  if (!AGENT_PERMISSION_MODES.includes(permissions)) {
    throw new TerminalError(
      `permissions is one of ${AGENT_PERMISSION_MODES.join(', ')}`,
    )
  }
  const folder =
    typeof body.folder === 'string' && body.folder.trim()
      ? body.folder.trim()
      : null
  return spawnTerminal(
    {
      agent,
      folder,
      permissions,
      cols: size(body.cols, 100),
      rows: size(body.rows, 30),
    },
    caller,
  )
}

async function answer(
  req: Request,
  url: URL,
  context: RequestContext | null,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  const caller = callerOf(req, context, false)
  switch (route) {
    case 'GET /api/mixing/terminals':
      return Response.json({
        data: {
          terminals: listTerminals(),
          canRun: canRunShell(caller),
        },
      })
    case 'GET /api/mixing/terminals/agents':
      return Response.json({ data: agentAvailability() })
    case 'POST /api/mixing/terminals':
      return Response.json(
        { data: await spawnFrom(req, caller) },
        { status: 201 },
      )
    case 'POST /api/mixing/terminals/open-path': {
      // The path opens on this computer's screen: only its own windows ask.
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
    const canInput = canRunShell(caller)
    return Response.json({
      data: { ticket: issueTerminalTicket(id, canInput), canInput },
    })
  }
  if (req.method === 'POST' && action === 'restart') {
    return Response.json({ data: restartTerminal(id, caller) })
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
 * closing, and opening a path a terminal printed. What a terminal prints or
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
          : 500
    if (status === 500) {
      mixingLogger.error('Terminal request failed', {
        route: url.pathname,
        error: String(error),
      })
    }
    const message = error instanceof Error ? error.message : String(error)
    return handleCors(req, Response.json({ error: message }, { status }))
  }
}
