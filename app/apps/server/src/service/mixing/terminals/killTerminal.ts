import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { terminalRegistry } from './terminalRegistry'
import { requirePermission } from '../mcp/requirePermission'
import type { ToolCaller } from '../mcp/types'

/**
 * Ends a terminal and takes it off the list (AI Mixing's kill_terminal);
 * false when there was none. Stopping runs nothing, so `mixing.terminals_run`
 * is enough.
 */
export function killTerminal(id: string, caller: ToolCaller): boolean {
  requirePermission(caller, 'mixing.terminals_run', 'Closing a terminal')
  const session = terminalRegistry.get(id)
  if (!session) return false
  terminalRegistry.delete(id)
  session.close()
  notifyTerminalsChanged()
  return true
}
