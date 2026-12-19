import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import { clientBuildStamp } from './clientBuildStamp'
import { CLIENT_DIR } from './repoPaths'

const STAMP_FILE = `${CLIENT_DIR}dist/.build-stamp`

/**
 * Builds the client into dist/ unless dist/ was already built from exactly
 * these sources (dist/.build-stamp), so a run of a few specs doesn't spend
 * 30 s of 2 CPUs on a build nothing changed.
 */
export function ensureClientBuild(): void {
  const stamp = clientBuildStamp()
  const built =
    existsSync(`${CLIENT_DIR}dist/index.html`) &&
    existsSync(STAMP_FILE) &&
    readFileSync(STAMP_FILE, 'utf8').trim() === stamp
  if (built) {
    process.stdout.write(
      '[test] client build is up to date (dist/.build-stamp)\n',
    )
    return
  }
  process.stdout.write(
    '[test] building the client (sources changed since dist/ was built)\n',
  )
  execFileSync('bun', ['run', 'build'], {
    cwd: CLIENT_DIR,
    stdio: 'inherit',
    timeout: 15 * 60_000,
  })
  writeFileSync(STAMP_FILE, `${stamp}\n`)
}
