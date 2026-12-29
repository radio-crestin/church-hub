import {
  type AgentPermissionModes,
  COMMAND_MODES,
  type CommandMode,
  DEFAULT_AGENT_PERMISSION_MODES,
} from './agentPermissionModes'
import { getSetting } from '../../../settings'

/** This PC's setting (app_settings, never synced; the settings API leaves it alone). */
export const AGENT_PERMISSIONS_KEY = 'mixing_agent_permissions'

/** The modes up to v0.1.119, as what each let the agent do about commands; the two that asked still ask. */
const EARLIER: Record<string, CommandMode> = {
  bypass: 'free',
  'full-access': 'free',
  'accept-edits': 'ask',
  plan: 'off',
}

const pick = (saved: unknown, fallback: CommandMode): CommandMode => {
  const mode = EARLIER[String(saved)] ?? saved
  return COMMAND_MODES.includes(mode as CommandMode)
    ? (mode as CommandMode)
    : fallback
}

/** The saved modes; a missing or unknown one is its default. */
export function readAgentPermissionModes(): AgentPermissionModes {
  const value = getSetting('app_settings', AGENT_PERMISSIONS_KEY)?.value
  const saved = (value ? JSON.parse(value) : {}) as Record<string, unknown>
  const defaults = DEFAULT_AGENT_PERMISSION_MODES
  return {
    claudeCode: pick(saved.claudeCode, defaults.claudeCode),
    codex: pick(saved.codex, defaults.codex),
  }
}
