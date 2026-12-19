import { holdsPermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import { agentName } from '../service/mixing/agents/agentName'
import type { ToolCaller } from '../service/mixing/mcp/types'
import { SESSION_HEADER } from '../service/mixing/terminals/constants'
import { terminalRegistry } from '../service/mixing/terminals/terminalRegistry'
import { ALL_PERMISSIONS } from '../service/users'

/** The permissions a request holds, for choosing the tools it may see. */
export const permissionsOf = (context: RequestContext | null) =>
  ALL_PERMISSIONS.filter((permission) => holdsPermission(context, permission))

/** Whoever calls over MCP is an agent; over REST, a person unless it used the agent token. */
export function callerOf(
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
    localAgent: context?.agent === true,
    ...(agent && { sessionId: sessionOf(req) }),
  }
}

/** The running Church Hub session an agent says it runs in; undefined for any other. */
function sessionOf(req: Request): string | undefined {
  const id = req.headers.get(SESSION_HEADER)?.trim()
  return id && terminalRegistry.has(id) ? id : undefined
}
