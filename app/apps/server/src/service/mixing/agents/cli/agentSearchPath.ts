import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'

/**
 * Where agents' programs are looked for: the server's PATH, then the folders
 * their installers use. An app started from the Dock, the Start menu or a
 * desktop launcher doesn't get the PATH a terminal has, so `claude` in
 * ~/.local/bin or Homebrew's folder would be missed. Also the PATH their
 * commands run with: an npm-installed agent needs `node` from it.
 */
export function agentSearchPath(): string {
  const home = homedir()
  const common = [
    join(home, '.local', 'bin'),
    join(home, '.claude', 'local'),
    join(home, '.bun', 'bin'),
    join(home, '.npm-global', 'bin'),
    join(home, '.volta', 'bin'),
  ]
  const perPlatform =
    process.platform === 'win32'
      ? [process.env.APPDATA && join(process.env.APPDATA, 'npm')]
      : process.platform === 'darwin'
        ? ['/opt/homebrew/bin', '/usr/local/bin']
        : ['/usr/local/bin']
  return [process.env.PATH, ...common, ...perPlatform]
    .filter((dir): dir is string => Boolean(dir))
    .join(delimiter)
}
