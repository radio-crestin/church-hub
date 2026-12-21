/**
 * Fails when two tracked paths differ only by letter case. macOS and Windows
 * check out such a pair as one file, and import specifiers collide too:
 * `./StripClipboard` resolved to `stripClipboard.ts` on a Mac, so the client
 * build broke there while Linux built it (T-340). Directories, full paths and
 * paths without their script extension are all compared.
 *
 * Usage: bun scripts/check-case-collisions.ts (checks the git repo it runs in)
 */
import { execFileSync } from 'node:child_process'

const SCRIPT_EXTENSION = /\.(d\.ts|[mc]?tsx?|[mc]?jsx?)$/

function trackedPaths(): string[] {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 10_000,
  }).trim()
  return execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 30_000,
    maxBuffer: 256 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean)
}

/** Every name a path claims on a case-insensitive disk or import resolver. */
function claimedNames(path: string): string[] {
  const parts = path.split('/')
  const directories = parts
    .slice(0, -1)
    .map((_, i) => parts.slice(0, i + 1).join('/'))
  return [...directories, path, path.replace(SCRIPT_EXTENSION, '')]
}

function findCollisions(paths: string[]): string[][] {
  const byKey = new Map<string, Set<string>>()
  for (const path of paths) {
    for (const name of claimedNames(path)) {
      const key = name.toLowerCase()
      const names = byKey.get(key) ?? new Set<string>()
      names.add(name)
      byKey.set(key, names)
    }
  }
  return [...byKey.values()]
    .filter((names) => names.size > 1)
    .map((names) => [...names])
}

const collisions = findCollisions(trackedPaths())
if (collisions.length > 0) {
  console.error(
    'Paths that differ only by case (macOS and Windows keep only one of each):',
  )
  for (const names of collisions) console.error(`  ${names.join('  <->  ')}`)
  process.exit(1)
}
console.log('case collisions: none')
