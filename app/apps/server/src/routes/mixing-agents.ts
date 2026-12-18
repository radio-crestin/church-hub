import { z } from 'zod'

import { answerAgentSetup } from './mixing-agent-setup'
import { holdsPermission } from '../middleware/permissions'
import type { CheckPermission } from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import { agentConnection } from '../service/mixing/agents/agentConnection'
import { agentName } from '../service/mixing/agents/agentName'
import { AgentCliError } from '../service/mixing/agents/connect/runAgentCli'
import { rotateAgentToken } from '../service/mixing/agents/rotateAgentToken'
import { audioErrorStatus } from '../service/mixing/audio/audioErrorStatus'
import { AudioProcessError } from '../service/mixing/audio/audioProcessError'
import {
  MixingConflictError,
  MixingInputError,
  MixingNotConnectedError,
  MixingNotFoundError,
  MixingPermissionError,
  MixingTooLargeError,
} from '../service/mixing/console/mixingErrors'
import { mixingLogger } from '../service/mixing/logger'
import { findMixingTool, MIXING_TOOLS } from '../service/mixing/mcp/mixingTools'
import { serveMixingMcp } from '../service/mixing/mcp/serveMixingMcp'
import { type ToolCaller, ToolImage } from '../service/mixing/mcp/types'
import { ALL_PERMISSIONS } from '../service/users'

type HandleCors = (req: Request, res: Response) => Response

const TOOL_PATH = /^\/api\/mixing\/tools\/([a-z0-9_]+)$/

/** The permissions a request holds, for choosing the tools it may see. */
const permissionsOf = (context: RequestContext | null) =>
  ALL_PERMISSIONS.filter((permission) => holdsPermission(context, permission))

/** Whoever calls over MCP is an agent; over REST, a person unless it used the agent token. */
function callerOf(
  req: Request,
  context: RequestContext | null,
  overMcp: boolean,
): ToolCaller {
  const agent = overMcp || context?.agent === true
  return {
    kind: agent ? 'agent' : 'user',
    agent: agent ? agentName(req) : null,
    userId: context?.userId ?? null,
    permissions: permissionsOf(context),
    admin: context?.authType === 'app',
  }
}

async function readInput(req: Request): Promise<unknown> {
  const text = await req.text()
  if (text.trim() === '') return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new MixingInputError('The body must be JSON')
  }
}

/** A tool's REST twin: the same function MCP calls, its input checked by the same schema. */
async function callToolOverRest(
  req: Request,
  name: string,
  context: RequestContext | null,
  checkPermission: CheckPermission,
): Promise<Response> {
  const tool = findMixingTool(name)
  if (!tool) return Response.json({ error: 'No such tool' }, { status: 404 })
  const refused = checkPermission(tool.permission)
  if (refused) return refused
  const parsed = tool.input.safeParse(await readInput(req))
  if (!parsed.success) {
    throw new MixingInputError(z.prettifyError(parsed.error))
  }
  const output = await tool.run(parsed.data, {
    ...callerOf(req, context, false),
    signal: req.signal,
  })
  if (output instanceof ToolImage) {
    return new Response(new Uint8Array(output.png), {
      headers: { 'Content-Type': 'image/png' },
    })
  }
  return Response.json({ data: output ?? null })
}

async function answer(
  req: Request,
  url: URL,
  context: RequestContext | null,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  if (url.pathname === '/api/mixing/mcp') {
    const refused = checkPermission('mixing.view')
    if (refused) return refused
    return serveMixingMcp(req, {
      caller: callerOf(req, context, true),
      permissions: permissionsOf(context),
    })
  }
  const toolName = req.method === 'POST' && url.pathname.match(TOOL_PATH)?.[1]
  if (toolName) {
    return callToolOverRest(req, toolName, context, checkPermission)
  }
  const route = `${req.method} ${url.pathname}`
  switch (route) {
    case 'GET /api/mixing/tools': {
      const refused = checkPermission('mixing.view')
      if (refused) return refused
      const held = permissionsOf(context)
      return Response.json({
        data: MIXING_TOOLS.filter((tool) => held.includes(tool.permission)).map(
          (tool) => ({
            name: tool.name,
            description: tool.description,
            permission: tool.permission,
            readOnly: tool.readOnly ?? false,
            inputSchema: z.toJSONSchema(tool.input, { io: 'input' }),
          }),
        ),
      })
    }
    case 'GET /api/mixing/agents/connection':
      return (
        checkPermission('mixing.setup') ??
        Response.json({ data: agentConnection() })
      )
    case 'POST /api/mixing/agents/token': {
      const refused = checkPermission('mixing.setup')
      if (refused) return refused
      rotateAgentToken()
      return Response.json({ data: agentConnection() })
    }
    default:
      return answerAgentSetup(req, url, context, checkPermission)
  }
}

function errorStatus(error: unknown): number {
  if (error instanceof MixingInputError) return 400
  if (error instanceof MixingPermissionError) return 403
  if (error instanceof MixingNotConnectedError) return 409
  if (error instanceof AudioProcessError) return audioErrorStatus(error)
  if (error instanceof MixingNotFoundError) return 404
  if (error instanceof MixingTooLargeError) return 413
  if (error instanceof MixingConflictError) return 409
  // The agent's own command failed: Church Hub is fine, the agent isn't.
  if (error instanceof AgentCliError) return 502
  return 500
}

/**
 * AI agents in Mixing: the MCP endpoint (`/api/mixing/mcp`, streamable
 * HTTP), every mixing tool's REST twin (`POST /api/mixing/tools/{name}`),
 * and what Settings › Mixing › AI agents shows and does to connect one. Agents authenticate with the
 * agent token from this computer, or as a signed-in or paired client.
 */
export async function handleMixingAgentRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  context: RequestContext | null,
): Promise<Response | null> {
  const ours =
    url.pathname === '/api/mixing/mcp' ||
    url.pathname.startsWith('/api/mixing/tools') ||
    url.pathname.startsWith('/api/mixing/agents/')
  if (!ours) return null
  try {
    const response = await answer(req, url, context, checkPermission)
    return response && handleCors(req, response)
  } catch (error) {
    const status = errorStatus(error)
    if (status >= 500) {
      mixingLogger.error('Mixing agent request failed', {
        route: url.pathname,
        error: String(error),
      })
    }
    const message = error instanceof Error ? error.message : String(error)
    // The audio process words its refusals for people (a ping that didn't come back): the app shows them as they are.
    const source = error instanceof AudioProcessError ? 'audio' : undefined
    return handleCors(
      req,
      Response.json({ error: message, source }, { status }),
    )
  }
}
