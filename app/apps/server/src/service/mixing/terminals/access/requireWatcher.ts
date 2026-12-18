import { canWatch } from './canWatch'
import { refuse } from './refuse'
import type { TerminalCaller } from './TerminalCaller'

/** Refuses a caller who may not see the terminals (canWatch): a 403. */
export function requireWatcher(caller: TerminalCaller, what: string): void {
  if (!canWatch(caller)) refuse(caller, what)
}
