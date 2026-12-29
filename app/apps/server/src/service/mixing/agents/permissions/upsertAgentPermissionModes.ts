import type { AgentPermissionModes } from './agentPermissionModes'
import {
  AGENT_PERMISSIONS_KEY,
  readAgentPermissionModes,
} from './readAgentPermissionModes'
import { upsertSetting } from '../../../settings'
import { mixingLogger } from '../../logger'

/** Saves the modes changed (whoever may run a terminal here: the route checks). */
export function upsertAgentPermissionModes(
  change: Partial<AgentPermissionModes>,
): AgentPermissionModes {
  const next = { ...readAgentPermissionModes(), ...change }
  const result = upsertSetting('app_settings', {
    key: AGENT_PERMISSIONS_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(
      `Saving the agents' permission modes failed: ${result.error}`,
    )
  }
  mixingLogger.info("Agents' permission modes changed", next)
  return next
}
