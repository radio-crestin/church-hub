import { ConversationSession } from './conversation/ConversationSession'
import type { SessionMode } from './conversation/types'
import { createSession, type RunningSession } from './createSession'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { TerminalError } from './TerminalError'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo } from './types'

/** The ids being replaced now: one replace at a time per session. */
const replacing = new Set<string>()

/**
 * Runs a session's agent again in its place, same id, folder and label,
 * shown as `mode`: the old one ends first (its viewers get `replaced` and
 * attach to the new one at once), so Claude Code's or Codex's session is
 * resumed by one program at a time. The new one has a fresh plan, so a
 * rotated agent token and the current permission mode reach it.
 *
 * A second switch or restart of the same session while one runs (a double
 * tap, a second administrator) is refused with 409. The new one starts only
 * if it is still the registered one: closed meanwhile (a close, Church Hub
 * quitting), it never starts, so no program runs that nothing can reach.
 */
export async function replaceSession(
  old: RunningSession,
  mode: SessionMode,
): Promise<TerminalInfo> {
  if (replacing.has(old.id)) {
    throw new TerminalError('It is being restarted: try again in a moment', 409)
  }
  replacing.add(old.id)
  try {
    const { cols, rows } = old.info()
    const session = createSession({
      id: old.id,
      agent: old.agent,
      label: old.label,
      sessionDir: old.sessionDir,
      cwd: old.cwd,
      mode,
      agentSessionId: old.agentSessionId,
      history: old instanceof ConversationSession ? old.history() : [],
      fromTerminal: old.mode === 'terminal',
      cols,
      rows,
    })
    terminalRegistry.set(old.id, session)
    await old.close({ replaced: true })
    if (terminalRegistry.get(old.id) !== session) {
      throw new TerminalError('It was closed meanwhile', 409)
    }
    session.start()
    notifyTerminalsChanged()
    return session.info()
  } finally {
    replacing.delete(old.id)
  }
}
