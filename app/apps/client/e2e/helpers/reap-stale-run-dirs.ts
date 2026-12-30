import { existsSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'

import { MEMORY_DISK } from './memory-disk'
import { reapLeftoverProcesses } from './reap-leftover-processes'
import { e2eRunDir, isOwnRunDir, RUN_DIR_PREFIX } from './run-dir'
import { removeTempDir } from './temp-dir'

/** A run touches its folder whenever a spec makes or removes a temp folder. */
const STALE_AFTER_MS = 3 * 60 * 60 * 1000

/**
 * Cleans up after earlier runs that were killed before their globalTeardown:
 * kills what their specs left running on this run's port block, so this run
 * finds its ports free, and removes their folders, from the disk and from
 * memory: our own on these ports at once, others' once untouched
 * for three hours. Only runs whose runner is gone; the age matters too, since
 * a run in another pid namespace (a task session) looks gone from here. The
 * parts of a run start side by side and all clean up: a folder one of them
 * removed first is done with.
 */
export function reapStaleRunDirs(): void {
  for (const base of new Set([tmpdir(), MEMORY_DISK])) {
    if (existsSync(base)) reapIn(base)
  }
}

function reapIn(base: string): void {
  const own = basename(e2eRunDir())
  for (const name of readdirSync(base)) {
    if (!name.startsWith(RUN_DIR_PREFIX)) continue
    if (name === own || isRunning(runnerPid(name))) continue
    const dir = join(base, name)
    try {
      const folder = statSync(dir, { throwIfNoEntry: false })
      // Every user of the machine shares the memory disk: theirs is theirs.
      if (!folder || !isOurs(folder.uid)) continue
      reapLeftoverProcesses(dir)
      const isStale = Date.now() - folder.mtimeMs >= STALE_AFTER_MS
      if (isStale || isOwnRunDir(name)) removeTempDir(dir)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
      process.stderr.write(
        `[e2e] could not clean up the run folder ${dir}: ${error}\n`,
      )
    }
  }
}

/** Windows has no user ids: a temp folder is its user's own there. */
const isOurs = (uid: number) =>
  process.getuid === undefined || uid === process.getuid()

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
