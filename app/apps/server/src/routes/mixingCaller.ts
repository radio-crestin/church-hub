import { holdsPermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import { agentName } from '../service/mixing/agents/agentName'
import type { ToolCaller } from '../service/mixing/mcp/types'
import { isReviewSession } from '../service/mixing/terminals/identity/isReviewSession'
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
    // A copied administrator's sign-in reaches nothing on this computer.
    admin: context?.authType === 'app' && !context.openSignIn,
    localAgent: context?.agent === true,
    ...(context?.openSignIn && { openSignIn: true }),
    ...(context?.agentSession && {
      sessionId: context.agentSession,
      review: isReviewSession(context.agentSession),
    }),
  }
}
