import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

import type { E2eBuild } from './e2eBuilds'
import { REPO_ROOT } from './repoPaths'

/** Files under a build's inputs that no build reads, unless an input names them. */
const NOT_INPUTS =
  /^app\/apps\/client\/(e2e|scripts|dist[^/]*|test-results|playwright-report)\/|^app\/apps\/client\/(e2e-|playwright\.config\.ts$)/
/** Build settings that change nothing in a browser (it talks to its page's own origin, config.ts). */
const PORT_SETTINGS = new Set(['VITE_API_PORT', 'VITE_SERVER_PORT'])
/** The settings Vite reads for a build (vite.config.ts): git ignores them, so it never lists them. */
const ENV_FILES = [
  '.env',
  '.env.local',
  '.env.production',
  '.env.production.local',
]

/**
 * A hash of everything a build is made of: every input file's content
 * (tracked, changed or new), its command, the VITE_* settings and the .env files.
 */
export function e2eBuildStamp({ args, env, inputs }: E2eBuild): string {
  const files = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '--', ...inputs],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
    },
  )
    .split('\n')
    .filter((file) => file && (inputs.includes(file) || !NOT_INPUTS.test(file)))
    .sort()
  const hasher = new Bun.CryptoHasher('sha1')
  hasher.update(args.join(' '))
  for (const file of files) {
    hasher.update(file)
    // A tracked file deleted in the worktree is still listed.
    const path = `${REPO_ROOT}${file}`
    hasher.update(existsSync(path) ? readFileSync(path) : 'deleted')
  }
  for (const name of ENV_FILES) {
    const path = `${REPO_ROOT}app/${name}`
    if (existsSync(path)) hasher.update(name).update(readFileSync(path))
  }
  for (const [name, value] of Object.entries({
    ...process.env,
    ...env,
  }).sort()) {
    if (name.startsWith('VITE_') && !PORT_SETTINGS.has(name))
      hasher.update(`${name}=${value}`)
  }
  return hasher.digest('hex')
}
