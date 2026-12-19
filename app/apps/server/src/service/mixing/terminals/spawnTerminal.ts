import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'

import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { createAgentSession } from './agent-sessions/createAgentSession'
import { checkWorkingFolder } from './checkWorkingFolder'
import { MAX_TERMINALS } from './constants'
import { ConversationSession } from './conversation/ConversationSession'
import { createSession, type RunningSession } from './createSession'
import { openSessionIdentity } from './identity/openSessionIdentity'
import { sessionIdentities } from './identity/sessionIdentities'
import { defaultShell } from './launch/defaultShell'
import { sessionFiles } from './launch/sessionFiles'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { TerminalError } from './TerminalError'
import { terminalLabel } from './terminalLabel'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo, TerminalRequest } from './types'
import { agentConnection } from '../agents/agentConnection'
import { mixReviewPrompt } from '../playbooks/mixReviewPrompt'

/** `t` and base-36 letters and digits, as the routes match it. */
const newTerminalId = () =>
  `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/**
 * Starts a session (AI Mixing's spawn_terminal, with create_agent_session):
 * a new session folder with the MCP config, know-how and the playbooks as
 * skills, then the agent,
 * headless as a conversation or in a PTY, or the shell, working in that
 * folder or the one the person chose. Claude Code gets its session id now,
 * so its terminal and its conversation are one session. Each session gets
 * its own token (its MCP identity); a proposals-only one's is refused every write
 * to a mixer.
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
  if ((request.mixReview || request.review) && request.agent === 'shell') {
    throw new TerminalError('A Mix review runs an agent, not a shell')
  }
  const id = newTerminalId()
  openSessionIdentity(id, request.review === true)
  const sessionDir = createAgentSession(sessionFiles(agentConnection().url))
  let session: RunningSession
  try {
    session = createSession({
      id,
      agent: request.agent,
      label: terminalLabel(request.agent, defaultShell().label),
      sessionDir,
      cwd: folder ?? sessionDir,
      mode: request.agent === 'shell' ? 'terminal' : request.mode,
      agentSessionId: request.agent === 'claude-code' ? randomUUID() : null,
      history: [],
      fromTerminal: false,
      cols: request.cols,
      rows: request.rows,
    })
  } catch (error) {
    // Nothing will run there: the folder goes now, not in a week.
    rmSync(sessionDir, { recursive: true, force: true })
    sessionIdentities.delete(id)
    throw error
  }
  terminalRegistry.set(id, session)
  session.start()
  const prompt = request.mixReview
    ? mixReviewPrompt(request.prompt, request.review === true)
    : request.prompt
  if (prompt && session instanceof ConversationSession) {
    session.begin(prompt)
  }
  notifyTerminalsChanged()
  return session.info()
}
