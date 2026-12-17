import { defaultShell } from './defaultShell'
import { AGENT_PROGRAMS } from './launchPlan'
import { resolveProgram } from './resolveProgram'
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
  const agents = Object.entries(AGENT_PROGRAMS) as [
    Exclude<TerminalAgent, 'shell'>,
    string,
  ][]
  return [
    ...agents.map(([agent, program]) => {
      const path = resolveProgram(program)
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
