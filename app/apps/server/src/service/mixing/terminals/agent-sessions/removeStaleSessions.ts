import { readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { isSessionDir } from './isSessionDir'
import { sessionsDir } from './sessionsDir'
import { mixingLogger } from '../../logger'
import { SESSION_MAX_AGE_MS } from '../constants'

/**
 * Removes session folders untouched for a week (AI Mixing's
 * remove_stale_sessions), except those a terminal still runs in (by their
 * folder name). Returns how many it removed.
 */
export function removeStaleSessions(
  inUse: ReadonlySet<string> = new Set(),
  now = Date.now(),
): number {
  const root = sessionsDir()
  let entries: string[]
  try {
    entries = readdirSync(root)
  } catch {
    return 0
  }
  let removed = 0
  for (const name of entries) {
    const dir = join(root, name)
    if (!isSessionDir(dir, root) || inUse.has(name)) continue
    try {
      const stats = statSync(dir)
      if (!stats.isDirectory() || now - stats.mtimeMs < SESSION_MAX_AGE_MS) {
        continue
      }
      rmSync(dir, { recursive: true, force: true })
      removed++
    } catch (error) {
      mixingLogger.warn('Could not remove an old agent session folder', {
        dir,
        error: String(error),
      })
    }
  }
  if (removed > 0) {
    mixingLogger.info(`Removed ${removed} old agent session folder(s)`)
  }
  return removed
}
