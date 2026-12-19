import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { sessionIdentities } from './identity/sessionIdentities'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { terminalRegistry } from './terminalRegistry'
import { stopSessionRuns } from '../playbooks/runs/stopSessionRuns'

/**
 * Ends a terminal and takes it off the list (AI Mixing's kill_terminal);
 * false when there was none. The playbook it ran stops with it. An administrator's, as starting one is: a
 * member must not end an administrator's running session.
 */
export function killTerminal(id: string, caller: TerminalCaller): boolean {
  requireShellRunner(caller, 'Closing a terminal')
  const session = terminalRegistry.get(id)
  if (!session) return false
  terminalRegistry.delete(id)
  sessionIdentities.delete(id)
  void session.close()
  stopSessionRuns(id)
  notifyTerminalsChanged()
  return true
}
