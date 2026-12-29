import { MIXING_QUERY_KEY } from '../constants'

export const TERMINALS_QUERY_KEY = [...MIXING_QUERY_KEY, 'terminals'] as const
export const TERMINAL_AGENTS_QUERY_KEY = [
  ...TERMINALS_QUERY_KEY,
  'agents',
] as const

/** This device's terminal text size, and the one it has at first. */
export const FONT_SIZE_KEY = 'church-hub-terminal-font-size'
export const DEFAULT_FONT_SIZE = 14
export const MIN_FONT_SIZE = 9
export const MAX_FONT_SIZE = 24

/** The terminal this device shows, kept across visits. */
export const SELECTED_TERMINAL_KEY = 'church-hub-terminal-selected'

/** The size a terminal starts at before the view measures itself. */
export const DEFAULT_COLS = 100
export const DEFAULT_ROWS = 30

/** The system's monospace (DESIGN.md names none for terminals). */
export const TERMINAL_FONT =
  "ui-monospace, 'SF Mono', Menlo, 'Cascadia Mono', Consolas, 'DejaVu Sans Mono', 'Liberation Mono', monospace"

/** How the CLI of each agent is installed, for one that isn't. */
export const INSTALL_HINTS: Record<'claude-code' | 'codex', string> = {
  'claude-code': 'npm install -g @anthropic-ai/claude-code',
  codex: 'npm install -g @openai/codex',
}

/** Who sees the terminals: watching, or running them (which includes watching). */
export const TERMINAL_VIEW_PERMISSIONS = [
  'mixing.terminals_watch',
  'mixing.terminals_run',
]

/** The agent last started here: a new session, and Guide me on a playbook, start it again. */
export const LAST_AGENT_KEY = 'church-hub-terminal-agent'

/** Conversation or Terminal, as last chosen here: how a new session opens. */
export const LAST_MODE_KEY = 'church-hub-terminal-mode'

/** The mutation that starts a terminal, from wherever it is asked for. */
export const START_TERMINAL_KEY = [...TERMINALS_QUERY_KEY, 'start'] as const

/** How the change log names each agent (server: service/mixing/agents/agentName.ts). */
export const LOGGED_AS: Record<'claude-code' | 'codex', string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
}
