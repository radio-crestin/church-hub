import { searchPath } from './searchPath'

/** Markers of an agent session: a terminal started from inside one must not look nested. */
const SESSION_MARKERS = [
  'CLAUDECODE',
  'CLAUDE_PID',
  'CLAUDE_CODE_CHILD_SESSION',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_SSE_PORT',
  'CLAUDE_CODE_EXECPATH',
  'CLAUDE_CODE_SESSION_ID',
  'CLAUDE_CODE_SESSION_ATTENDED',
  'CLAUDE_EFFORT',
  'AI_AGENT',
]
const SESSION_PREFIXES = ['CLAUDE_CODE_SESSION_', 'CLAUDE_CODE_MESSAGING_']

/** The terminal that started Church Hub, which this one isn't. */
const LAUNCHER_TERMINAL = [
  'TERMINAL_EMULATOR',
  'TERM_SESSION_ID',
  'TERM_PROGRAM_VERSION',
  'WT_SESSION',
  'WT_PROFILE_ID',
  'TMUX',
  'TMUX_PANE',
  'STY',
  'ITERM_SESSION_ID',
  'ITERM_PROFILE',
  'KITTY_WINDOW_ID',
  'KITTY_PID',
  'ALACRITTY_WINDOW_ID',
  'ALACRITTY_SOCKET',
  'VSCODE_INJECTION',
  'VSCODE_GIT_IPC_HANDLE',
  'GHOSTTY_RESOURCES_DIR',
  'WARP_IS_LOCAL_SHELL_SESSION',
  'VTE_VERSION',
  'TERMINATOR_UUID',
  'TILIX_ID',
  'LC_TERMINAL',
  'LC_TERMINAL_VERSION',
  'COLUMNS',
  'LINES',
]
const LAUNCHER_PREFIXES = [
  'CONEMU',
  'WEZTERM_',
  'ZELLIJ',
  'KONSOLE_DBUS_',
  'INTELLIJ_TERMINAL_',
  '__JETBRAINS_INTELLIJ_',
]

/** Set by an agent that started Church Hub: they'd change how the tab's programs print. */
const AGENT_OUTPUT_SETTINGS = [
  'NO_COLOR',
  'FORCE_COLOR',
  'PYTHONIOENCODING',
  'GIT_TERMINAL_PROMPT',
  'TRACEPARENT',
]

function keep(name: string, startedByAgent: boolean): boolean {
  if (SESSION_MARKERS.includes(name)) return false
  if (SESSION_PREFIXES.some((prefix) => name.startsWith(prefix))) return false
  if (
    name.startsWith('CODEX_') &&
    name !== 'CODEX_HOME' &&
    name !== 'CODEX_API_KEY'
  ) {
    return false
  }
  if (LAUNCHER_TERMINAL.includes(name)) return false
  if (LAUNCHER_PREFIXES.some((prefix) => name.startsWith(prefix))) return false
  return !(startedByAgent && AGENT_OUTPUT_SETTINGS.includes(name))
}

/**
 * A terminal's environment (AI Mixing's terminals.rs): Church Hub's own,
 * without the markers of the agent or terminal that started it, with the
 * search PATH, a 256-colour UTF-8 terminal, then the session's own values.
 */
export function terminalEnv(
  extra: Record<string, string>,
  base: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const startedByAgent = SESSION_MARKERS.some((name) => base[name])
  const env: Record<string, string> = {}
  for (const [name, value] of Object.entries(base)) {
    if (value !== undefined && keep(name, startedByAgent)) env[name] = value
  }
  // Windows keeps it as Path; one entry, or the child sees two.
  for (const name of Object.keys(env)) {
    if (name.toUpperCase() === 'PATH') delete env[name]
  }
  return {
    ...env,
    PATH: searchPath(),
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
    LANG: base.LANG || 'en_US.UTF-8',
    TERM_PROGRAM: 'Church-Hub',
    ...extra,
  }
}
