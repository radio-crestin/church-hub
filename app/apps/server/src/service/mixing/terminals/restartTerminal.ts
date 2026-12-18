import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { planFor } from './launch/planFor'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { TerminalSession } from './stream/TerminalSession'
import { TerminalError } from './TerminalError'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo } from './types'

/**
 * Runs a terminal's program again in its place, same id, folder and label
 * (AI Mixing's spawn_terminal with an id that exists), with a new plan, so
 * a rotated agent token reaches it: its viewers get `replaced` and attach
 * to the new one.
 */
export function restartTerminal(
  id: string,
  caller: TerminalCaller,
): TerminalInfo {
  requireShellRunner(caller, 'Restarting a terminal')
  const old = terminalRegistry.get(id)
  if (!old) throw new TerminalError('No such terminal', 404)
  const { cols, rows } = old.info()
  const plan = planFor({
    agent: old.agent,
    permissions: old.permissions,
    terminalId: id,
    label: old.label,
    sessionDir: old.sessionDir,
    cwd: old.cwd,
  })
  const session = new TerminalSession({
    id,
    agent: old.agent,
    label: old.label,
    sessionDir: old.sessionDir,
    cwd: old.cwd,
    permissions: old.permissions,
    plan,
    cols,
    rows,
    onChange: notifyTerminalsChanged,
  })
  void old.close({ replaced: true })
  terminalRegistry.set(id, session)
  session.start()
  notifyTerminalsChanged()
  return session.info()
}
