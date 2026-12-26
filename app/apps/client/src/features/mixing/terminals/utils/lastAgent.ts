import { LAST_AGENT_KEY } from '../constants'
import { TERMINAL_AGENTS, type TerminalAgent } from '../types'

/** What the last terminal started here runs, and so the next one; Claude the first time. */
export function lastAgent(): TerminalAgent {
  const last = localStorage.getItem(LAST_AGENT_KEY)
  return TERMINAL_AGENTS.find((agent) => agent === last) ?? 'claude-code'
}
