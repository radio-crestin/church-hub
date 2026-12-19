import { type LaunchContext, launchPlan } from './launchPlan'
import { agentConnection } from '../../agents/agentConnection'
import { readAgentPermissionModes } from '../../agents/permissions/readAgentPermissionModes'
import { MixingInputError } from '../../console/mixingErrors'
import { isReviewSession } from '../identity/isReviewSession'
import { sessionToken } from '../identity/sessionToken'
import type { LaunchPlan } from '../types'

/**
 * A terminal's launch plan with Church Hub's MCP address as it is now, the
 * session's own token (its identity: a proposals-only one's is refused every write
 * to a mixer), and
 * the agents' permission modes as Settings › Mixing › AI agents has them.
 * An agent that can't launch (not installed, arguments Windows would split)
 * is the caller's to fix: a MixingInputError, answered with 400.
 */
export function planFor(
  context: Omit<LaunchContext, 'mcpUrl' | 'token' | 'modes' | 'review'>,
  modes = readAgentPermissionModes(),
): LaunchPlan {
  const { url } = agentConnection()
  const token = sessionToken(context.terminalId)
  const review = isReviewSession(context.terminalId)
  try {
    return launchPlan({ ...context, modes, mcpUrl: url, token, review })
  } catch (error) {
    throw new MixingInputError(
      error instanceof Error ? error.message : String(error),
    )
  }
}
