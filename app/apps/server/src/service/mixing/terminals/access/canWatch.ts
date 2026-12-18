import { reachesTerminals } from './reachesTerminals'
import type { TerminalCaller } from './TerminalCaller'

/** Seeing the terminals and watching one: a person with a terminal permission, from this computer or with other devices allowed; never an agent. */
export function canWatch(caller: TerminalCaller): boolean {
  return (
    caller.kind === 'user' &&
    (caller.permissions.includes('mixing.terminals_watch') ||
      caller.permissions.includes('mixing.terminals_run')) &&
    reachesTerminals(caller)
  )
}
