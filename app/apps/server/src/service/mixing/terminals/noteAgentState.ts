import { claudeSessionExists } from './conversation/claude/readClaudeTranscript'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { terminalRegistry } from './terminalRegistry'
import { isThinkingLevel } from '../agents/thinking/thinkingLevels'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/**
 * What a session's Claude Code said it is on now (its hooks, sessionFiles):
 * after `/clear` it is another session, and `/effort` or `/model` typed in
 * it changes how much it thinks. So a restart, or the other view, goes on
 * with what was on screen, at the level it had. Anything else is passed over.
 */
export function noteAgentState(
  id: string,
  state: { sessionId: unknown; level: unknown },
): void {
  const session = terminalRegistry.get(id)
  if (session?.agent !== 'claude-code') return
  const { sessionId, level } = state
  if (
    typeof sessionId === 'string' &&
    UUID.test(sessionId) &&
    claudeSessionExists(session.sessionDir, sessionId)
  ) {
    session.agentSessionId = sessionId
  }
  if (isThinkingLevel(session.agent, level) && level !== session.thinking) {
    session.thinking = level
    notifyTerminalsChanged()
  }
}
