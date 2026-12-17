import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo } from './types'

/** Every terminal, oldest first (AI Mixing's list_terminals). */
export function listTerminals(): TerminalInfo[] {
  return [...terminalRegistry.values()]
    .map((session) => session.info())
    .sort((a, b) => a.createdAt - b.createdAt)
}
