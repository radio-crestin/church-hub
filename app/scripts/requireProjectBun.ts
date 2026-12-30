import { packageManager } from '../package.json'

/**
 * Stops the full tests and the builds churches get unless they use the Bun
 * app/package.json names (`packageManager`, which GitHub's builds read too):
 * a compiled app carries the Bun that built it, so another one here means
 * churches run what nobody tested. Both are checked: the Bun running this
 * script, and the one its steps start as `bun`.
 */
export function requireProjectBun(
  needed = packageManager.replace('bun@', ''),
): void {
  const onPath = Bun.spawnSync(['bun', '--version']).stdout.toString().trim()
  const used = { 'runs this script': Bun.version, 'is first on PATH': onPath }
  for (const [which, version] of Object.entries(used)) {
    if (version === needed) continue
    throw new Error(
      `Bun ${version} ${which}, but Church Hub is tested and built with Bun ${needed} (packageManager in app/package.json). Install that one: https://bun.sh/docs/installation`,
    )
  }
}
