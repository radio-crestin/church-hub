import { z } from 'zod'

import { answerAgentSetup } from './mixing-agent-setup'
import { callerOf, permissionsOf } from './mixingCaller'
import { errorStatus } from './mixingErrorStatus'
import { withChangeGroups } from './withChangeGroups'
import type { CheckPermission } from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import { agentConnection } from '../service/mixing/agents/agentConnection'
import { rotateAgentToken } from '../service/mixing/agents/rotateAgentToken'
import { mixingErrorBody } from '../service/mixing/console/mixingErrorBody'
import { MixingInputError } from '../service/mixing/console/mixingErrors'
import { mixingLogger } from '../service/mixing/logger'
import { runInSession } from '../service/mixing/mcp/callingSession'
import { findMixingTool } from '../service/mixing/mcp/findMixingTool'
import { requireAllowedInSession } from '../service/mixing/mcp/requireAllowedInSession'
import { toolsFor } from '../service/mixing/mcp/toolsFor'
import { ToolImage } from '../service/mixing/mcp/types'

type HandleCors = (req: Request, res: Response) => Response

const TOOL_PATH = /^\/api\/mixing\/tools\/([a-z0-9_]+)$/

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
  const tool = await findMixingTool(name)
  if (!tool) return Response.json({ error: 'No such tool' }, { status: 404 })
  const refused = checkPermission(tool.permission)
  if (refused) return refused
  const caller = callerOf(req, context, false)
  requireAllowedInSession(tool, caller)
  const parsed = tool.input.safeParse(await readInput(req))
  if (!parsed.success) {
    throw new MixingInputError(z.prettifyError(parsed.error))
  }
  const output = await runInSession(caller, () =>
    tool.run(parsed.data, { ...caller, signal: req.signal }),
  )
  if (output instanceof ToolImage) {
    return new Response(new Uint8Array(output.bytes), {
      headers: { 'Content-Type': output.mimeType },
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
    // The MCP SDK and the server built on it load with the first agent.
    const { serveMixingMcp } = await import(
      '../service/mixing/mcp/serveMixingMcp'
    )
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
      const caller = callerOf(req, context, false)
      return Response.json({
        data: (await toolsFor(caller, permissionsOf(context))).map((tool) => ({
          name: tool.name,
          description: tool.description,
          permission: tool.permission,
          readOnly: tool.readOnly ?? false,
          inputSchema: z.toJSONSchema(tool.input, { io: 'input' }),
        })),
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
    const response = await withChangeGroups(req, () =>
      answer(req, url, context, checkPermission),
    )
    return response && handleCors(req, response)
  } catch (error) {
    const status = errorStatus(error)
    if (status >= 500) {
      mixingLogger.error('Mixing agent request failed', {
        route: url.pathname,
        error: String(error),
      })
    }
    return handleCors(req, Response.json(mixingErrorBody(error), { status }))
  }
}
