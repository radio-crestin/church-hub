import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { killProcessTree } from './kill-process-tree'
import { processStart } from './process-start'
import { type TrackedProcessRecord, trackedProcessesDir } from './spawn-tracked'
import { BASE_PORT } from '../../playwright.config'

/**
 * Kills the processes a run's specs started (spawnTracked) that are still
 * running after their worker is gone: a worker killed outright never ran its
 * exit handler. Only those of this run's port block (TEST_PORT), which this
 * run is about to use, and only while each is still the process recorded,
 * never one that reused its pid.
 */
export function reapLeftoverProcesses(runDir: string): void {
  const dir = trackedProcessesDir(runDir)
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const file = join(dir, name)
    const leftover = JSON.parse(
      readFileSync(file, 'utf8'),
    ) as TrackedProcessRecord
    if (leftover.basePort !== BASE_PORT) continue
    if (leftover.start && processStart(leftover.pid) === leftover.start) {
      process.stderr.write(
        `[e2e] killing a process a spec left running (pid ${leftover.pid}): ${leftover.command}\n`,
      )
      killProcessTree(leftover.pid)
    }
    rmSync(file, { force: true })
  }
}
