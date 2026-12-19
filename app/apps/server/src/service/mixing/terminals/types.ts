import type {
  AgentQuestion,
  ConversationControl,
  QuestionContext,
  SessionMode,
} from './conversation/types'

/** What a terminal runs: an agent connected to Church Hub's mixing, or this computer's shell. */
export type TerminalAgent = 'claude-code' | 'codex' | 'shell'

export const TERMINAL_AGENTS: readonly TerminalAgent[] = [
  'claude-code',
  'codex',
  'shell',
]

/** What starts a terminal: who runs, where, and its first size. */
export interface TerminalRequest {
  agent: TerminalAgent
  /** A folder of the person's to work in; null works in the session's own folder. */
  folder: string | null
  /** An agent's first view; a shell is always a terminal. */
  mode: SessionMode
  cols: number
  rows: number
  /** A conversation's first message, said as the agent starts (Start on a playbook). */
  prompt?: string
  /** Runs the mix-review playbook, with `prompt` as what to review: the agent listens and fixes what it hears (proposes, with `review`). */
  mixReview?: boolean
  /** Proposals-only: the person approves each change, so the agent proposes and is refused every write to a mixer. */
  review?: boolean
}

/** A terminal as the list shows it (AI Mixing's TerminalInfo). */
export interface TerminalInfo {
  id: string
  agent: TerminalAgent
  label: string
  /** The session's own folder (MCP config, know-how). */
  sessionDir: string
  /** Where the program runs: the session's folder or the one the person chose. */
  cwd: string
  createdAt: number
  cols: number
  rows: number
  running: boolean
  exitCode: number | null
  /** It could not start (the program is missing): why. */
  error: string | null
  viewers: number
  /** Shown as a conversation (the agent headless) or as its terminal. */
  mode: SessionMode
  /** A conversation's agent is working on a turn. */
  busy: boolean
  /** What its agent waits on the person for (a question, a permission); null when nothing. */
  waiting: WaitingPrompt | null
  /** Proposals-only: the person approves each change; its agent proposes, and writes to no mixer. */
  review: boolean
}

/** A question or permission prompt a session waits on, for the app's notice. */
export interface WaitingPrompt {
  requestId: string
  kind: 'question' | 'ask'
  /** The question, or the tool asking for permission. */
  text: string
  context: QuestionContext | null
  /** The whole question (kind 'question'), for a card shown outside the chat (Guide me). */
  question?: AgentQuestion
}

/** The program, its arguments and environment for one terminal. */
export interface LaunchPlan {
  command: string
  args: string[]
  env: Record<string, string>
}

/** A file of the session's folder, relative to it with `/`. */
export interface SessionFile {
  path: string
  content: string
}

/** Where a viewer's output and control messages go (its socket). */
export interface ViewerSink {
  output: (bytes: Uint8Array) => void
  control: (message: TerminalControl) => void
  /** Bytes sent but not yet written to the network: a slow viewer is resynced. */
  pending: () => number
  close: () => void
}

/** Windows' pseudo console, for xterm.js's `windowsPty` option; null elsewhere. */
export interface WindowsPty {
  backend: 'conpty'
  buildNumber: number
}

/** The JSON messages a viewer gets beside the output bytes (AI Mixing's protocol 1). */
export type TerminalControl =
  | {
      t: 'hello'
      protocol: 1
      /** The stream offset of the first byte that follows. */
      offset: number
      /** Clear the screen first: what follows starts from the oldest byte still held. */
      reset: boolean
      /** Where live output begins: bytes before it are the replay. */
      live: number
      cols: number
      rows: number
      /** The PTY's size follows this viewer. */
      yours: boolean
      canInput: boolean
      running: boolean
      exitCode: number | null
      windowsPty: WindowsPty | null
    }
  | { t: 'size'; cols: number; rows: number; yours: boolean }
  | { t: 'exit'; code: number | null }
  | { t: 'closed' }
  | { t: 'replaced' }
  | { t: 'error'; message: string }
  | ConversationControl
