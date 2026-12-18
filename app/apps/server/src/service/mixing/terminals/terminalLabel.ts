import { terminalRegistry } from './terminalRegistry'
import type { TerminalAgent } from './types'

const AGENT_NAMES: Record<Exclude<TerminalAgent, 'shell'>, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
}

/** "Claude Code 2": the agent's name (the shell's own, like bash) and the next free number. */
export function terminalLabel(agent: TerminalAgent, shellName: string): string {
  const name = agent === 'shell' ? shellName : AGENT_NAMES[agent]
  const taken = new Set(
    [...terminalRegistry.values()]
      .filter((session) => session.agent === agent)
      .map((session) => session.label),
  )
  let number = 1
  while (taken.has(`${name} ${number}`)) number++
  return `${name} ${number}`
}
