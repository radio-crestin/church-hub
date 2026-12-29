import { ConversationSession } from './conversation/ConversationSession'
import { claudeProtocol } from './conversation/claude/claudeProtocol'
import {
  claudeSessionExists,
  readClaudeTranscript,
} from './conversation/claude/readClaudeTranscript'
import { codexProtocol } from './conversation/codex/codexProtocol'
import type { ConversationItem, SessionMode } from './conversation/types'
import { planFor } from './launch/planFor'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { TerminalSession } from './stream/TerminalSession'
import type { TerminalAgent } from './types'
import { readAgentPermissionModes } from '../agents/permissions/readAgentPermissionModes'
import {
  DEFAULT_THINKING_LEVEL,
  type ThinkingLevel,
} from '../agents/thinking/thinkingLevels'

/** A running session, whichever way it is shown. */
export type RunningSession = TerminalSession | ConversationSession

export interface SessionSpec {
  id: string
  agent: TerminalAgent
  label: string
  sessionDir: string
  /** A shell is always a terminal. */
  mode: SessionMode
  agentSessionId: string | null
  /** How long its agent thinks; null for a shell. */
  thinking: ThinkingLevel | null
  /** The conversation so far, when this session continues another. */
  history: ConversationItem[]
  /** The one this replaces was a terminal. */
  fromTerminal: boolean
  cols: number
  rows: number
}

/** What Codex did in its terminal stays there: the conversation says so. */
const terminalNotice = (): ConversationItem => ({
  id: `notice-terminal-${Date.now()}`,
  kind: 'notice',
  text: '',
  key: 'terminalWork',
})

/**
 * A session, not started yet: the agent in its terminal (a PTY), or run
 * headless and shown as a conversation, with its launch plan as things are
 * now (the session's own token, the permission modes). Claude Code's conversation
 * comes from its transcript, so turns taken in its terminal show too.
 */
export function createSession(spec: SessionSpec): RunningSession {
  const modes = readAgentPermissionModes()
  const resumable =
    spec.agentSessionId !== null &&
    (spec.agent !== 'claude-code' ||
      claudeSessionExists(spec.sessionDir, spec.agentSessionId))
  const plan = planFor(
    {
      agent: spec.agent,
      terminalId: spec.id,
      label: spec.label,
      sessionDir: spec.sessionDir,
      mode: spec.mode,
      agentSessionId: spec.agentSessionId,
      thinking: spec.thinking,
      resumable,
    },
    modes,
  )
  const common = {
    id: spec.id,
    agent: spec.agent,
    label: spec.label,
    sessionDir: spec.sessionDir,
    plan,
    agentSessionId: spec.agentSessionId,
    thinking: spec.thinking,
    cols: spec.cols,
    rows: spec.rows,
    onChange: notifyTerminalsChanged,
  }
  if (spec.mode === 'terminal' || spec.agent === 'shell') {
    return new TerminalSession(common)
  }
  if (spec.agent === 'claude-code') {
    const transcript =
      spec.agentSessionId && resumable
        ? readClaudeTranscript(spec.sessionDir, spec.agentSessionId)
        : []
    return new ConversationSession({
      ...common,
      history: transcript.length > 0 ? transcript : spec.history,
      protocol: claudeProtocol,
    })
  }
  return new ConversationSession({
    ...common,
    history: spec.fromTerminal
      ? [...spec.history, terminalNotice()]
      : spec.history,
    protocol: codexProtocol({
      cwd: spec.sessionDir,
      mode: modes.codex,
      threadId: resumable ? spec.agentSessionId : null,
      thinking: spec.thinking ?? DEFAULT_THINKING_LEVEL,
    }),
  })
}
