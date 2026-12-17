import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { TerminalSession } from './stream/TerminalSession'
import { TerminalError } from './TerminalError'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo } from './types'

/**
 * Runs a terminal's program again in its place, same id, folder and label
 * (AI Mixing's spawn_terminal with an id that exists): its viewers get
 * `replaced` and attach to the new one.
 */
export function restartTerminal(id: string): TerminalInfo {
  const old = terminalRegistry.get(id)
  if (!old) throw new TerminalError('No such terminal', 404)
  const { cols, rows } = old.info()
  const session = new TerminalSession({
    id,
    agent: old.agent,
    label: old.label,
    sessionDir: old.sessionDir,
    cwd: old.cwd,
    plan: old.plan,
    cols,
    rows,
    onChange: notifyTerminalsChanged,
  })
  old.close({ replaced: true })
  terminalRegistry.set(id, session)
  session.start()
  notifyTerminalsChanged()
  return session.info()
}
