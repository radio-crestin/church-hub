import { canRunShell } from './canRunShell'
import { refuse } from './refuse'
import type { TerminalCaller } from './TerminalCaller'

/** Refuses a caller who may not run a shell here (canRunShell): a 403. */
export function requireShellRunner(caller: TerminalCaller, what: string): void {
  if (!canRunShell(caller)) refuse(caller, what)
}
