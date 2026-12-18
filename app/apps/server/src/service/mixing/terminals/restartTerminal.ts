import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { oneReplaceAtATime } from './oneReplaceAtATime'
import { replaceSession } from './replaceSession'
import { TerminalError } from './TerminalError'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo } from './types'

/**
 * Runs a session again in its place (AI Mixing's spawn_terminal with an id
 * that exists), shown as it was; an agent resumes its own session.
 */
export function restartTerminal(
  id: string,
  caller: TerminalCaller,
): Promise<TerminalInfo> {
  requireShellRunner(caller, 'Restarting a terminal')
  return oneReplaceAtATime(id, async () => {
    const old = terminalRegistry.get(id)
    if (!old) throw new TerminalError('No such terminal', 404)
    return replaceSession(old, old.mode)
  })
}
