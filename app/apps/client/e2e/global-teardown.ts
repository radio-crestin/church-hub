import { reapLeftoverProcesses } from './helpers/reap-leftover-processes'
import { e2eMemoryRunDir, e2eRunDir } from './helpers/run-dir'
import { removeTempDir } from './helpers/temp-dir'

/**
 * Runs once, after every worker has exited (a worker kills what its specs
 * started as it exits, spawn-tracked.ts): kills whatever a worker killed
 * outright left running, then removes this run's temp folder, on the disk and
 * in memory, with whatever a failed, timed-out or interrupted spec left in it.
 * Should that fail, the next run's globalSetup reaps it.
 */
export default function globalTeardown() {
  reapLeftoverProcesses(e2eRunDir())
  for (const dir of [e2eRunDir(), e2eMemoryRunDir()]) {
    try {
      removeTempDir(dir)
    } catch (error) {
      process.stderr.write(
        `[e2e] could not remove this run's temp folder ${dir}: ${error}\n`,
      )
    }
  }
}
