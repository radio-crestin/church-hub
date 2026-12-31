import { REPO_ROOT } from './repoRoot'

/**
 * Installs what the checks need (nothing to do when it is there): Superfactory
 * runs a release's tests in a fresh copy that has none.
 */
export async function installDependencies(): Promise<void> {
  for (const cwd of ['app', 'churchhub-backend']) {
    const install = Bun.spawn(['bun', 'install', '--frozen-lockfile'], {
      cwd: `${REPO_ROOT}${cwd}`,
      stdio: ['ignore', 'inherit', 'inherit'],
    })
    if ((await install.exited) !== 0) {
      throw new Error(`bun install failed in ${cwd}`)
    }
  }
}
