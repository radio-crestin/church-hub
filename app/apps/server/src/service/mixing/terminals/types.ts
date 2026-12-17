/** What a terminal runs: an agent connected to Church Hub's mixing, or this computer's shell. */
export type TerminalAgent = 'claude-code' | 'codex' | 'shell'

export const TERMINAL_AGENTS: readonly TerminalAgent[] = [
  'claude-code',
  'codex',
  'shell',
]

/** How much an agent may do without asking (AI Mixing's agent-permissions). */
export type AgentPermissionMode = 'ask' | 'edits' | 'full'

export const AGENT_PERMISSION_MODES: readonly AgentPermissionMode[] = [
  'ask',
  'edits',
  'full',
]

/** What starts a terminal: who runs, where, and its first size. */
export interface TerminalRequest {
  agent: TerminalAgent
  /** A folder of the person's to work in; null works in the session's own folder. */
  folder: string | null
  permissions: AgentPermissionMode
  cols: number
  rows: number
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
