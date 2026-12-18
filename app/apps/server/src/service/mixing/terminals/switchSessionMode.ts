import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { ConversationSession } from './conversation/ConversationSession'
import type { SessionMode } from './conversation/types'
import { oneReplaceAtATime } from './oneReplaceAtATime'
import { replaceSession } from './replaceSession'
import { TerminalError } from './TerminalError'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo } from './types'

/**
 * Shows an agent's session the other way: its conversation continues in
 * its own terminal (`--resume`, `codex resume`), or its terminal session
 * continues as a conversation. A turn still running is never cut short:
 * it is refused (409) until the turn ends or is stopped. Only who may run
 * terminals switches, as the raw terminal is theirs. A second switch while
 * one runs waits for it, then finds the session already shown that way.
 */
export async function switchSessionMode(
  id: string,
  mode: SessionMode,
  caller: TerminalCaller,
): Promise<TerminalInfo> {
  requireShellRunner(caller, 'Switching a session to its terminal')
  return oneReplaceAtATime(id, async () => {
    const old = terminalRegistry.get(id)
    if (!old) throw new TerminalError('No such terminal', 404)
    if (old.agent === 'shell') {
      throw new TerminalError('A shell is always a terminal')
    }
    if (old.mode === mode) return old.info()
    if (old instanceof ConversationSession && old.isBusy()) {
      throw new TerminalError(
        'The agent is working on a turn: stop it, or wait for it to finish',
        409,
      )
    }
    return replaceSession(old, mode)
  })
}
