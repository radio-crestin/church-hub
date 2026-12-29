import { z } from 'zod'

import { callerOf } from './mixingCaller'
import { isLocalhost } from '../middleware/auth'
import type { CheckPermission } from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import { AGENT_IDS, CLI_AGENTS } from '../service/mixing/agents/cli/agentIds'
import { connectAgent } from '../service/mixing/agents/connect/connectAgent'
import { COMMAND_MODES } from '../service/mixing/agents/permissions/agentPermissionModes'
import { codexSetsApproval } from '../service/mixing/agents/permissions/codexSetsApproval'
import { readAgentPermissionModes } from '../service/mixing/agents/permissions/readAgentPermissionModes'
import { upsertAgentPermissionModes } from '../service/mixing/agents/permissions/upsertAgentPermissionModes'
import { agentStatus } from '../service/mixing/agents/status/agentStatus'
import { readThinkingLevels } from '../service/mixing/agents/thinking/readThinkingLevels'
import { THINKING_LEVELS } from '../service/mixing/agents/thinking/thinkingLevels'
import { upsertThinkingLevels } from '../service/mixing/agents/thinking/upsertThinkingLevels'
import { MixingInputError } from '../service/mixing/console/mixingErrors'
import { canRunShell } from '../service/mixing/terminals/access/canRunShell'
import { requireShellRunner } from '../service/mixing/terminals/access/requireShellRunner'
import { noteAgentState } from '../service/mixing/terminals/noteAgentState'

const modesInput = z.strictObject({
  claudeCode: z.enum(COMMAND_MODES).optional(),
  codex: z.enum(COMMAND_MODES).optional(),
})

const thinkingInput = z.strictObject({
  'claude-code': z.enum(THINKING_LEVELS['claude-code']).optional(),
  codex: z.enum(THINKING_LEVELS.codex).optional(),
})

const connectInput = z.strictObject({ agent: z.enum(CLI_AGENTS) })

/** A super admin or the system token: whoever may change this computer. */
const isAdmin = (context: RequestContext | null) => context?.authType === 'app'

const refused = (error: string) => Response.json({ error }, { status: 403 })

async function parse<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new MixingInputError(z.prettifyError(parsed.error))
  return parsed.data
}

/** Each agent's state now; Connect only for an administrator at this computer. */
function statusAnswer(req: Request, context: RequestContext | null) {
  return Response.json({
    data: {
      agents: AGENT_IDS.map((id) => agentStatus(id)),
      canConnect: isAdmin(context) && isLocalhost(req),
    },
  })
}

/** Who asks, as the terminals judge it: what an agent may run is theirs to choose who could run it themselves. */
const terminalCaller = (req: Request, context: RequestContext | null) => ({
  ...callerOf(req, context, false),
  local: isLocalhost(req),
})

function modesAnswer(req: Request, context: RequestContext | null) {
  return Response.json({
    data: {
      ...readAgentPermissionModes(),
      codexSetsApproval: codexSetsApproval(),
      canChange: canRunShell(terminalCaller(req, context)),
    },
  })
}

function thinkingAnswer(req: Request, context: RequestContext | null) {
  return Response.json({
    data: {
      ...readThinkingLevels(),
      canChange: canRunShell(terminalCaller(req, context)),
    },
  })
}

/**
 * Settings › Mixing › AI agents: each agent's state, whether it runs
 * commands and how much a new one thinks (read with Mixing setup, changed by who may run a terminal here) and Connect (an
 * administrator, from this computer only: it writes their agent's config).
 */
export async function answerAgentSetup(
  req: Request,
  url: URL,
  context: RequestContext | null,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`
  switch (route) {
    case 'GET /api/mixing/agents/status':
      return checkPermission('mixing.setup') ?? statusAnswer(req, context)
    case 'GET /api/mixing/agents/permissions':
      return checkPermission('mixing.setup') ?? modesAnswer(req, context)
    case 'PUT /api/mixing/agents/permissions': {
      const denied = checkPermission('mixing.setup')
      if (denied) return denied
      requireShellRunner(
        terminalCaller(req, context),
        'Choosing which agents run commands',
      )
      upsertAgentPermissionModes(await parse(req, modesInput))
      return modesAnswer(req, context)
    }
    case 'GET /api/mixing/agents/thinking':
      return checkPermission('mixing.setup') ?? thinkingAnswer(req, context)
    case 'PUT /api/mixing/agents/thinking': {
      const denied = checkPermission('mixing.setup')
      if (denied) return denied
      requireShellRunner(
        terminalCaller(req, context),
        'Choosing how much agents think',
      )
      upsertThinkingLevels(await parse(req, thinkingInput))
      return thinkingAnswer(req, context)
    }
    case 'POST /api/mixing/agents/session': {
      // Claude Code's hook, in a session of ours: what it says goes nowhere else.
      if (!context?.agentSession) {
        return refused('Only an agent in Mixer › Agents says how it is')
      }
      const said = (await req.json().catch(() => null)) as {
        session_id?: unknown
        effort?: { level?: unknown }
      } | null
      noteAgentState(context.agentSession, {
        sessionId: said?.session_id,
        level: said?.effort?.level,
      })
      return new Response(null, { status: 204 })
    }
    case 'POST /api/mixing/agents/connect': {
      const denied = checkPermission('mixing.setup')
      if (denied) return denied
      if (!isAdmin(context)) {
        return refused('Only an administrator can connect an agent')
      }
      if (!isLocalhost(req)) {
        return refused('Connect an agent on the Church Hub computer itself')
      }
      const { agent } = await parse(req, connectInput)
      await connectAgent(agent)
      return Response.json({ data: agentStatus(agent) })
    }
    default:
      return null
  }
}
