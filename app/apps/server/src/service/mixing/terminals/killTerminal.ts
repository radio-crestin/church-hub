import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { terminalRegistry } from './terminalRegistry'

/** Ends a terminal and takes it off the list (AI Mixing's kill_terminal); false when there was none. */
export function killTerminal(id: string): boolean {
  const session = terminalRegistry.get(id)
  if (!session) return false
  terminalRegistry.delete(id)
  session.close()
  notifyTerminalsChanged()
  return true
}
