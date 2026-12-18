import { createAgentSession } from './agent-sessions/createAgentSession'
import { checkWorkingFolder } from './checkWorkingFolder'
import { MAX_TERMINALS } from './constants'
import { defaultShell } from './launch/defaultShell'
import { AGENT_PROGRAMS, launchPlan } from './launch/launchPlan'
import { resolveProgram } from './launch/resolveProgram'
import { sessionFiles } from './launch/sessionFiles'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { requireShellRunner } from './requireShellRunner'
import { TerminalSession } from './stream/TerminalSession'
import { TerminalError } from './TerminalError'
import { terminalLabel } from './terminalLabel'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo, TerminalRequest } from './types'
import { agentConnection } from '../agents/agentConnection'
import type { ToolCaller } from '../mcp/types'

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
  caller: ToolCaller,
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
  const connection = agentConnection()
  const id = newTerminalId()
  const label = terminalLabel(request.agent, defaultShell().label)
  const sessionDir = createAgentSession(sessionFiles(connection.url))
  const cwd = folder ?? sessionDir
  const plan = launchPlan({
    agent: request.agent,
    permissions: request.permissions,
    terminalId: id,
    label,
    sessionDir,
    cwd,
    mcpUrl: connection.url,
    token: connection.token,
  })
  const session = new TerminalSession({
    id,
    agent: request.agent,
    label,
    sessionDir,
    cwd,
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
