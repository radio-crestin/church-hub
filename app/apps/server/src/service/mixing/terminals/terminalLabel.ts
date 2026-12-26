import { terminalRegistry } from './terminalRegistry'
import type { TerminalAgent } from './types'

const NAMES: Record<TerminalAgent, string> = {
  'claude-code': 'Claude',
  codex: 'Codex',
  shell: 'Shell',
}

/** A tab's name: "Claude", then "Claude 2" while the first is open. */
export function terminalLabel(agent: TerminalAgent): string {
  const taken = new Set(
    [...terminalRegistry.values()]
      .filter((session) => session.agent === agent)
      .map((session) => session.label),
  )
  const name = NAMES[agent]
  if (!taken.has(name)) return name
  let number = 2
  while (taken.has(`${name} ${number}`)) number++
  return `${name} ${number}`
}
