import { type LaunchContext, launchPlan } from './launchPlan'
import { agentConnection } from '../../agents/agentConnection'
import { readAgentPermissionModes } from '../../agents/permissions/readAgentPermissionModes'
import { MixingInputError } from '../../console/mixingErrors'
import type { LaunchPlan } from '../types'

/**
 * A terminal's launch plan with the agent connection as it is now (its URL,
 * and its token, which may have been rotated since the terminal started) and
 * the agents' permission modes as Settings › Mixing › AI agents has them.
 * An agent that can't launch (not installed, arguments Windows would split)
 * is the caller's to fix: a MixingInputError, answered with 400.
 */
export function planFor(
  context: Omit<LaunchContext, 'mcpUrl' | 'token' | 'modes'>,
): LaunchPlan {
  const { url, token } = agentConnection()
  try {
    return launchPlan({
      ...context,
      modes: readAgentPermissionModes(),
      mcpUrl: url,
      token,
    })
  } catch (error) {
    throw new MixingInputError(
      error instanceof Error ? error.message : String(error),
    )
  }
}
