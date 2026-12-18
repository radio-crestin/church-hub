import { readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { e2eRunDir, RUN_DIR_PREFIX } from './run-dir'
import { removeTempDir } from './temp-dir'

/** A run touches its folder whenever a spec makes or removes a temp folder. */
const STALE_AFTER_MS = 3 * 60 * 60 * 1000

/**
 * Removes the temp folders of earlier runs that were killed before their
 * globalTeardown: those untouched for three hours whose runner is gone.
 * The age matters too, since a run in another pid namespace (a task
 * session) looks gone from here.
 */
export function reapStaleRunDirs(): void {
  const own = e2eRunDir()
  for (const name of readdirSync(tmpdir())) {
    if (!name.startsWith(RUN_DIR_PREFIX)) continue
    const dir = join(tmpdir(), name)
    if (dir === own || !isStale(dir, name)) continue
    try {
      removeTempDir(dir)
    } catch (error) {
      process.stderr.write(
        `[e2e] could not remove the stale run folder ${dir}: ${error}\n`,
      )
    }
  }
}

function isStale(dir: string, name: string): boolean {
  if (Date.now() - statSync(dir).mtimeMs < STALE_AFTER_MS) return false
  const pid = Number(name.slice(RUN_DIR_PREFIX.length).split('-')[0])
  return !isRunning(pid)
}

function isRunning(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}
