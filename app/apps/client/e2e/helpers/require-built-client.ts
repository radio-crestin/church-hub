import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { BUILD_STAMP_FILE } from '../../buildStamp'

const CLIENT_DIR = fileURLToPath(new URL('../..', import.meta.url))
const DIST = join(CLIENT_DIR, 'dist')
/** Besides src/, what changes the build. */
const BUILD_INPUTS = ['index.html', 'vite.config.ts', 'package.json']

/** The newest modification time under `dir` (ms), one stat walk; dotfiles (.DS_Store, an editor's swap file) never change the build. */
function newestUnder(dir: string): number {
  let newest = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    const time = entry.isDirectory()
      ? newestUnder(path)
      : statSync(path).mtimeMs
    if (time > newest) newest = time
  }
  return newest
}

/** Why the build in dist can't serve this run, or null when it can. */
function buildProblem(port: string): string | null {
  const index = join(DIST, 'index.html')
  if (!existsSync(index)) return 'No client build in apps/client/dist'
  const source = Math.max(
    newestUnder(join(CLIENT_DIR, 'src')),
    ...BUILD_INPUTS.map((file) => statSync(join(CLIENT_DIR, file)).mtimeMs),
  )
  // ensureBuild's own mark, written last and at each check that nothing changed.
  const mark = join(DIST, '.build-stamp')
  if (statSync(existsSync(mark) ? mark : index).mtimeMs < source) {
    return 'The client build in apps/client/dist is older than its source'
  }
  const stamp = join(DIST, BUILD_STAMP_FILE)
  if (!existsSync(stamp)) {
    return `The client build in apps/client/dist has no ${BUILD_STAMP_FILE} (built before it was written)`
  }
  const { serverPort } = JSON.parse(readFileSync(stamp, 'utf8')) as {
    serverPort: string
  }
  if (serverPort && serverPort !== port) {
    return `The client build in apps/client/dist talks to port ${serverPort}, not TEST_PORT ${port}`
  }
  return null
}

/**
 * With CI set, Playwright serves apps/client/dist as it is and builds
 * nothing: a missing build answers "Not Found" on every page, a stale one
 * lacks the test ids the specs look for, and one built for another port
 * talks to another server. Stops the run up front, saying how to build.
 */
export function requireBuiltClient(): void {
  if (!process.env.CI) return
  const port = process.env.TEST_PORT ?? '3099'
  const problem = buildProblem(port)
  if (!problem) return
  throw new Error(
    `${problem}: with CI set the test servers serve it as built. Build it for this run first: VITE_API_PORT=${port} VITE_SERVER_PORT=${port} bun run build (in apps/client).`,
  )
}
