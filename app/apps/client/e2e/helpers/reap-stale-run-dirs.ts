import { readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { reapLeftoverProcesses } from './reap-leftover-processes'
import { e2eRunDir, RUN_DIR_PREFIX } from './run-dir'
import { removeTempDir } from './temp-dir'

/** A run touches its folder whenever a spec makes or removes a temp folder. */
const STALE_AFTER_MS = 3 * 60 * 60 * 1000

/**
 * Cleans up after earlier runs that were killed before their globalTeardown:
 * kills what their specs left running on this run's port block, so this run
 * finds its ports free, and removes their folders once untouched for three
 * hours. Only runs whose runner is gone; the age matters too, since a run in
 * another pid namespace (a task session) looks gone from here. The parts of a
 * run start side by side and all clean up: a folder one of them removed first
 * is done with.
 */
export function reapStaleRunDirs(): void {
  const own = e2eRunDir()
  for (const name of readdirSync(tmpdir())) {
    if (!name.startsWith(RUN_DIR_PREFIX)) continue
    const dir = join(tmpdir(), name)
    if (dir === own || isRunning(runnerPid(name))) continue
    try {
      reapLeftoverProcesses(dir)
      if (Date.now() - statSync(dir).mtimeMs < STALE_AFTER_MS) continue
      removeTempDir(dir)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
      process.stderr.write(
        `[e2e] could not clean up the stale run folder ${dir}: ${error}\n`,
      )
    }
  }
}

function runnerPid(name: string): number {
  return Number(name.slice(RUN_DIR_PREFIX.length).split('-')[0])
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
