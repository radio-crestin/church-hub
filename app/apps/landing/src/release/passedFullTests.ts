import type { HubRelease } from './pickDownloads'

/** The last version published only after its full tests had passed (docs/auto-update.md). */
const LAST_TESTED_FIRST = [0, 1, 129]

/**
 * Whether a version is sure to have passed its full tests. One offered to
 * churches has. A pre-release has only up to v0.1.129: later ones are
 * published before their tests end, and the hub's list doesn't say how they
 * ended.
 */
export function passedFullTests({ tag, prerelease }: HubRelease): boolean {
  if (!prerelease) return true
  const version = tag.replace(/^v/, '').split('.').map(Number)
  const differs = LAST_TESTED_FIRST.findIndex((part, i) => version[i] !== part)
  return differs === -1 || version[differs] < LAST_TESTED_FIRST[differs]
}
