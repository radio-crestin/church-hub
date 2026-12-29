import { useTerminalAgents } from './useTerminalAgents'
import { useTerminals } from './useTerminals'
import { LAST_AGENT_KEY } from '../constants'
import type { TerminalAgent } from '../types'

const AGENTS: TerminalAgent[] = ['claude-code', 'codex']

/**
 * The agents a new conversation can start with here (Claude Code, Codex:
 * installed, and this device allowed to run them), the one last started
 * first; `checked` once the list of installed agents has come, `unknown` when
 * it couldn't be read.
 */
export function useStartableAgents() {
  const list = useTerminals(true)
  const canRun = list.data?.canRun ?? false
  const agents = useTerminalAgents(canRun)
  const available = AGENTS.filter(
    (agent) => agents.data?.find((entry) => entry.agent === agent)?.available,
  )
  const last = localStorage.getItem(LAST_AGENT_KEY) as TerminalAgent | null
  const preferred = last && available.includes(last) ? last : available[0]
  return {
    list,
    canRun,
    available,
    preferred,
    checked: agents.isSuccess,
    unknown: agents.isError,
  }
}
