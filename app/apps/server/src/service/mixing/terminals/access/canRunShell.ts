import { reachesTerminals } from './reachesTerminals'
import type { TerminalCaller } from './TerminalCaller'

/**
 * A terminal runs a shell on this computer, so starting one, restarting or
 * closing it, typing into it or opening a path it printed is an
 * administrator's (a super admin or the system token) holding
 * `mixing.terminals_run`, from this computer or with other devices allowed;
 * never an agent's, never a viewer's (CH-290's rule for what changes the
 * computer).
 */
export function canRunShell(caller: TerminalCaller): boolean {
  return (
    caller.kind === 'user' &&
    caller.admin &&
    caller.permissions.includes('mixing.terminals_run') &&
    reachesTerminals(caller)
  )
}
