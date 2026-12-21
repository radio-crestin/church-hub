import { printCpuSamples } from './helpers/cpu-sampler'
import { reapLeftoverProcesses } from './helpers/reap-leftover-processes'
import { e2eRunDir } from './helpers/run-dir'
import { removeTempDir } from './helpers/temp-dir'

/**
 * Runs once, after every worker has exited (a worker kills what its specs
 * started as it exits, spawn-tracked.ts): kills whatever a worker killed
 * outright left running, then removes this run's temp folder with whatever a
 * failed, timed-out or interrupted spec left in it. Should that fail, the
 * next run's globalSetup reaps it.
 */
export default function globalTeardown() {
  printCpuSamples()
  const dir = e2eRunDir()
  reapLeftoverProcesses(dir)
  try {
    removeTempDir(dir)
  } catch (error) {
    process.stderr.write(
      `[e2e] could not remove this run's temp folder ${dir}: ${error}\n`,
    )
  }
}
