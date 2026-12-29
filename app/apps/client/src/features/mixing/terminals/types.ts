import type {
  AgentQuestion,
  QuestionContext,
  SessionMode,
} from './conversation/types'
import type { ThinkingLevel } from '../agents/thinkingLevels'

/** What a terminal runs (service/mixing/terminals/types.ts). */
export type TerminalAgent = 'claude-code' | 'codex' | 'shell'

export const TERMINAL_AGENTS: readonly TerminalAgent[] = [
  'claude-code',
  'codex',
  'shell',
]

export interface TerminalInfo {
  id: string
  agent: TerminalAgent
  label: string
  sessionDir: string
  createdAt: number
  cols: number
  rows: number
  running: boolean
  exitCode: number | null
  error: string | null
  viewers: number
  /** Shown as a conversation (the agent headless) or as its terminal. */
  mode: SessionMode
  /** A conversation's agent is working on a turn. */
  busy: boolean
  /** What its agent waits on the person for; null when nothing. */
  waiting: WaitingPrompt | null
  /** Proposals-only: the person approves each change; its agent proposes and never writes to a mixer. */
  review: boolean
  /** How long its agent thinks before it answers; null for a shell. */
  thinking: ThinkingLevel | null
  /** Started again, its agent goes on with the same conversation. */
  resumes: boolean
}

/** A question or permission prompt a session waits on, for the app's notice. */
export interface WaitingPrompt {
  requestId: string
  kind: 'question' | 'ask'
  /** The question, or the tool asking for permission. */
  text: string
  context: QuestionContext | null
  /** The whole question (kind 'question'), for its card outside the chat (Guide me). */
  question?: AgentQuestion
}

export interface TerminalList {
  terminals: TerminalInfo[]
  /** This person may start terminals and type in them (an administrator, here or with other devices allowed). */
  canRun: boolean
  /** "Terminals from other devices" is on. */
  otherDevices: boolean
  /** This person may change it: an administrator at this computer. */
  canChangeSettings: boolean
}

export interface AgentAvailability {
  agent: TerminalAgent
  program: string | null
  available: boolean
  label: string | null
}

export interface WindowsPty {
  backend: 'conpty'
  buildNumber: number
}

/** A viewer's first message: where the stream starts, the PTY's size, and what it may do. */
export interface TerminalHello {
  t: 'hello'
  offset: number
  reset: boolean
  live: number
  cols: number
  rows: number
  yours: boolean
  canInput: boolean
  running: boolean
  exitCode: number | null
  windowsPty: WindowsPty | null
}

export type TerminalControl =
  | TerminalHello
  | { t: 'size'; cols: number; rows: number; yours: boolean }
  | { t: 'exit'; code: number | null }
  | { t: 'closed' }
  | { t: 'replaced' }
  | { t: 'error'; message: string }
