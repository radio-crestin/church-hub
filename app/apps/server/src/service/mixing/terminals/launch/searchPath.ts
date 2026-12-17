import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'

import { mixingLogger } from '../../logger'

let cached: string | null = null

/** The PATH a login shell has: an app opened from the Dock or Start gets a short one. */
function loginShellPath(): string {
  if (process.platform === 'win32') return ''
  const shell = process.env.SHELL
  if (!shell || !isAbsolute(shell)) return ''
  try {
    return execFileSync(shell, ['-lc', 'printf %s "$PATH"'], {
      stdio: 'pipe',
      timeout: 3000,
      encoding: 'utf8',
    })
  } catch (error) {
    mixingLogger.debug('No login shell PATH', { error: String(error) })
    return ''
  }
}

/** Where agents' CLIs are usually installed, besides PATH. */
function commonDirs(): string[] {
  const home = homedir()
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA ?? join(home, 'AppData', 'Roaming')
    const local = process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')
    return [
      join(home, '.local', 'bin'),
      join(appData, 'npm'),
      join(local, 'Programs', 'claude'),
      join(home, '.bun', 'bin'),
      join(home, '.cargo', 'bin'),
    ]
  }
  return [
    join(home, '.local', 'bin'),
    join(home, '.claude', 'local'),
    join(home, '.bun', 'bin'),
    join(home, '.npm-global', 'bin'),
    join(home, '.cargo', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/usr/bin',
    '/bin',
  ]
}

/**
 * The PATH terminals run with and their programs are found on (AI Mixing's
 * paths::search_path): this process's, the login shell's, then the usual
 * install folders, each once.
 */
export function searchPath(): string {
  if (cached !== null) return cached
  const parts = [
    ...(process.env.PATH ?? '').split(delimiter),
    ...loginShellPath().split(delimiter),
    ...commonDirs(),
  ].filter(Boolean)
  cached = [...new Set(parts)].join(delimiter)
  return cached
}
