import { requireWatcher } from './access/requireWatcher'
import type { TerminalCaller } from './access/TerminalCaller'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo } from './types'

/** Every terminal, oldest first (AI Mixing's list_terminals), for a caller who may see them. */
export function listTerminals(caller: TerminalCaller): TerminalInfo[] {
  requireWatcher(caller, 'Seeing the terminals')
  return [...terminalRegistry.values()]
    .map((session) => session.info())
    .sort((a, b) => a.createdAt - b.createdAt)
}
