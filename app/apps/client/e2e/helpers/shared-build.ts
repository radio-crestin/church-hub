import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CLIENT_DIR = fileURLToPath(new URL('../..', import.meta.url))
const BUILD_TIMEOUT_MS = 15 * 60_000

const ready = new Set<string>()

/**
 * The folder of a build every worker shares (scripts/test-run/e2eBuilds.ts),
 * made first when its sources changed. Bun runs it: Playwright runs on Node.
 */
export function sharedBuild(
  name: 'public' | 'phone' | 'landing' | 'landing-no-releases',
): string {
  if (!ready.has(name)) {
    const result = spawnSync('bun', ['scripts/ensure-client-build.ts', name], {
      cwd: CLIENT_DIR,
      stdio: 'pipe',
      timeout: BUILD_TIMEOUT_MS,
    })
    if (result.status !== 0) {
      throw new Error(
        `the ${name} build failed:\n${result.stdout?.toString()}\n${result.stderr?.toString()}`,
      )
    }
    ready.add(name)
  }
  return join(CLIENT_DIR, 'dist-e2e', name)
}
