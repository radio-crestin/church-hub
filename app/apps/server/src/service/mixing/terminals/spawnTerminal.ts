import { rmSync } from 'node:fs'

import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { createAgentSession } from './agent-sessions/createAgentSession'
import { checkWorkingFolder } from './checkWorkingFolder'
import { MAX_TERMINALS } from './constants'
import { defaultShell } from './launch/defaultShell'
import { AGENT_PROGRAMS } from './launch/launchPlan'
import { planFor } from './launch/planFor'
import { resolveProgram } from './launch/resolveProgram'
import { sessionFiles } from './launch/sessionFiles'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { TerminalSession } from './stream/TerminalSession'
import { TerminalError } from './TerminalError'
import { terminalLabel } from './terminalLabel'
import { terminalRegistry } from './terminalRegistry'
import type { LaunchPlan, TerminalInfo, TerminalRequest } from './types'
import { agentConnection } from '../agents/agentConnection'

/** `t` and base-36 letters and digits, as the routes match it. */
const newTerminalId = () =>
  `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/**
 * Starts a terminal (AI Mixing's spawn_terminal, with create_agent_session):
 * a new session folder with the MCP config and know-how, then the agent or
 * shell in a PTY, working in that folder or the one the person chose.
 */
export function spawnTerminal(
  request: TerminalRequest,
  caller: TerminalCaller,
): TerminalInfo {
  requireShellRunner(caller, 'Starting a terminal')
  if (terminalRegistry.size >= MAX_TERMINALS) {
    throw new TerminalError(
      `At most ${MAX_TERMINALS} terminals run at once: close one first`,
      409,
    )
  }
  const folder =
    request.folder === null ? null : checkWorkingFolder(request.folder)
  if (
    request.agent !== 'shell' &&
    !resolveProgram(AGENT_PROGRAMS[request.agent])
  ) {
    throw new TerminalError(
      `${AGENT_PROGRAMS[request.agent]} is not installed on this computer`,
    )
  }
  const id = newTerminalId()
  const label = terminalLabel(request.agent, defaultShell().label)
  const sessionDir = createAgentSession(sessionFiles(agentConnection().url))
  const cwd = folder ?? sessionDir
  let plan: LaunchPlan
  try {
    plan = planFor({
      agent: request.agent,
      permissions: request.permissions,
      terminalId: id,
      label,
      sessionDir,
      cwd,
    })
  } catch (error) {
    // Nothing will run there: the folder goes now, not in a week.
    rmSync(sessionDir, { recursive: true, force: true })
    throw error
  }
  const session = new TerminalSession({
    id,
    agent: request.agent,
    label,
    sessionDir,
    cwd,
    permissions: request.permissions,
    plan,
    cols: request.cols,
    rows: request.rows,
    onChange: notifyTerminalsChanged,
  })
  terminalRegistry.set(id, session)
  session.start()
  notifyTerminalsChanged()
  return session.info()
}
