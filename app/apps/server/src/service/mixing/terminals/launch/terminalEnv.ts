import { agentSearchPath } from '../../agents/cli/agentSearchPath'

/**
 * What a terminal takes from Church Hub's own environment: who and where the
 * person is, their locale, proxies and certificates, and what an agent signs
 * in with. Nothing else: the server's port, mode, data folders and secrets
 * (CHURCH_HUB_*, NODE_ENV, TZ, client secrets) never reach a shell, nor do
 * the markers of the agent or terminal that started Church Hub.
 */
const ALLOWED = new Set(
  [
    // Who and where
    'HOME',
    'USER',
    'USERNAME',
    'LOGNAME',
    'SHELL',
    'TMPDIR',
    'TMP',
    'TEMP',
    'EDITOR',
    'VISUAL',
    'PAGER',
    'XDG_CONFIG_HOME',
    'XDG_DATA_HOME',
    'XDG_CACHE_HOME',
    'XDG_STATE_HOME',
    'XDG_RUNTIME_DIR',
    'DISPLAY',
    'WAYLAND_DISPLAY',
    'DBUS_SESSION_BUS_ADDRESS',
    'SSH_AUTH_SOCK',
    '__CF_USER_TEXT_ENCODING',
    // Locale
    'LANG',
    'LANGUAGE',
    // Network
    'HTTP_PROXY',
    'HTTPS_PROXY',
    'ALL_PROXY',
    'NO_PROXY',
    'SSL_CERT_FILE',
    'SSL_CERT_DIR',
    'NODE_EXTRA_CA_CERTS',
    // What the agents sign in with
    'ANTHROPIC_API_KEY',
    'ANTHROPIC_BASE_URL',
    'CLAUDE_CONFIG_DIR',
    'OPENAI_API_KEY',
    'OPENAI_BASE_URL',
    'CODEX_HOME',
    'CODEX_API_KEY',
    // Windows essentials
    'SYSTEMROOT',
    'SYSTEMDRIVE',
    'WINDIR',
    'COMSPEC',
    'PATHEXT',
    'APPDATA',
    'LOCALAPPDATA',
    'USERPROFILE',
    'HOMEDRIVE',
    'HOMEPATH',
    'PROGRAMFILES',
    'PROGRAMFILES(X86)',
    'PROGRAMW6432',
    'PROGRAMDATA',
    'COMMONPROGRAMFILES',
    'COMMONPROGRAMFILES(X86)',
    'PUBLIC',
    'ALLUSERSPROFILE',
    'COMPUTERNAME',
    'USERDOMAIN',
    'OS',
    'PROCESSOR_ARCHITECTURE',
    'NUMBER_OF_PROCESSORS',
  ].map((name) => name.toUpperCase()),
)

/** The terminal that started Church Hub sets these; this one isn't it. */
const LAUNCHER_LOCALE = ['LC_TERMINAL', 'LC_TERMINAL_VERSION']

function allowed(name: string): boolean {
  const upper = name.toUpperCase()
  if (ALLOWED.has(upper)) return true
  return upper.startsWith('LC_') && !LAUNCHER_LOCALE.includes(upper)
}

/**
 * A terminal's environment (AI Mixing's terminals.rs, from an allow-list):
 * the allowed part of Church Hub's own, the search PATH, a 256-colour UTF-8
 * terminal, then the session's own values.
 */
export function terminalEnv(
  extra: Record<string, string>,
  base: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [name, value] of Object.entries(base)) {
    if (value !== undefined && allowed(name)) env[name] = value
  }
  return {
    ...env,
    PATH: agentSearchPath(),
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
    LANG: base.LANG || 'en_US.UTF-8',
    TERM_PROGRAM: 'Church-Hub',
    ...extra,
  }
}
