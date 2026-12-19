import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

import { REPO_ROOT } from './repoPaths'

/** What the built client is made of: its own sources, the server code the web app's in-browser server bundles, the shared packages. */
const INPUTS = [
  'app/apps/client',
  'app/apps/server/src',
  'app/packages',
  'app/package.json',
  'app/bun.lock',
]
/** Client files no build reads. */
const NOT_INPUTS =
  /^app\/apps\/client\/(e2e|scripts|dist[^/]*|test-results|playwright-report)\/|^app\/apps\/client\/e2e-/
/** Build settings that change nothing in a browser (it talks to its page's own origin, config.ts). */
const PORT_SETTINGS = new Set(['VITE_API_PORT', 'VITE_SERVER_PORT'])

/**
 * A hash of everything `vite build` turns into dist/: every input file's
 * content (tracked, changed or new) and the VITE_* settings.
 */
export function clientBuildStamp(): string {
  const files = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '--', ...INPUTS],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
    },
  )
    .split('\n')
    .filter((file) => file && !NOT_INPUTS.test(file))
    .sort()
  const hasher = new Bun.CryptoHasher('sha1')
  for (const file of files) {
    hasher.update(file)
    // A tracked file deleted in the worktree is still listed.
    const path = `${REPO_ROOT}${file}`
    hasher.update(existsSync(path) ? readFileSync(path) : 'deleted')
  }
  for (const [name, value] of Object.entries(process.env).sort()) {
    if (name.startsWith('VITE_') && !PORT_SETTINGS.has(name))
      hasher.update(`${name}=${value}`)
  }
  return hasher.digest('hex')
}
