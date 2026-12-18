import { defaultShell } from './defaultShell'
import { CLI_AGENTS } from '../../agents/cli/agentIds'
import { findAgentProgram } from '../../agents/cli/findAgentProgram'
import type { TerminalAgent } from '../types'

export interface AgentAvailability {
  agent: TerminalAgent
  /** The program it runs, when it is on this computer. */
  program: string | null
  available: boolean
  /** The shell's own name (bash, PowerShell); null for agents. */
  label: string | null
}

/** Which agents this computer can run in a terminal (AI Mixing's detectAgents). */
export function agentAvailability(): AgentAvailability[] {
  const shell = defaultShell()
  return [
    ...CLI_AGENTS.map((agent) => {
      const path = findAgentProgram(agent)
      return { agent, program: path, available: path !== null, label: null }
    }),
    {
      agent: 'shell' as const,
      program: shell.program,
      available: true,
      label: shell.label,
    },
  ]
}
