import { isAgentConnected } from './isAgentConnected'
import { lastAgentChangeAt } from './lastAgentChangeAt'
import { AGENT_NAMES, type AgentId, isCliAgent } from '../cli/agentIds'
import { findAgentProgram } from '../cli/findAgentProgram'

/** An agent is active while its last mixing change is this recent. */
export const ACTIVE_WINDOW_MS = 2 * 60_000

export interface AgentStatus {
  id: AgentId
  /** Its program is on this computer; null for an app Church Hub can't look for (Claude Desktop). */
  installed: boolean | null
  /** Church Hub's MCP server is in its config; null when Church Hub doesn't read it (Claude Desktop). */
  connected: boolean | null
  /** It changed the mix in the last two minutes. */
  active: boolean
  /** When it last did, within that window (ms); null otherwise. */
  lastChangeAt: number | null
}

/** One agent's state, read now: its program, its config and the change log. */
export function agentStatus(id: AgentId, now = Date.now()): AgentStatus {
  const lastChangeAt = lastAgentChangeAt(
    AGENT_NAMES[id],
    now - ACTIVE_WINDOW_MS,
  )
  return {
    id,
    installed: isCliAgent(id) ? findAgentProgram(id) !== null : null,
    connected: isCliAgent(id) ? isAgentConnected(id) : null,
    active: lastChangeAt !== null,
    lastChangeAt,
  }
}
