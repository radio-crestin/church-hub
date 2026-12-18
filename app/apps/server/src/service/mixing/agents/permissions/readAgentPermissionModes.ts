import {
  type AgentPermissionModes,
  CLAUDE_CODE_MODES,
  CODEX_MODES,
  DEFAULT_AGENT_PERMISSION_MODES,
} from './agentPermissionModes'
import { getSetting } from '../../../settings'

/** This PC's setting (app_settings, never synced; the settings API leaves it alone). */
export const AGENT_PERMISSIONS_KEY = 'mixing_agent_permissions'

const pick = <T extends string>(
  modes: readonly T[],
  saved: unknown,
  fallback: T,
): T => (modes.includes(saved as T) ? (saved as T) : fallback)

/** The saved modes; a missing or unknown one is its default. */
export function readAgentPermissionModes(): AgentPermissionModes {
  const value = getSetting('app_settings', AGENT_PERMISSIONS_KEY)?.value
  const saved = (value ? JSON.parse(value) : {}) as Record<string, unknown>
  return {
    claudeCode: pick(
      CLAUDE_CODE_MODES,
      saved.claudeCode,
      DEFAULT_AGENT_PERMISSION_MODES.claudeCode,
    ),
    codex: pick(CODEX_MODES, saved.codex, DEFAULT_AGENT_PERMISSION_MODES.codex),
  }
}
