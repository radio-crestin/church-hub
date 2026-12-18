import { e2eRunDir } from './helpers/run-dir'
import { removeTempDir } from './helpers/temp-dir'

/**
 * Runs once, after every worker has exited (so the servers the specs started,
 * which exit with their worker, no longer hold files in it): removes this
 * run's temp folder with whatever a failed, timed-out or interrupted spec
 * left in it. Should that fail, the next run's globalSetup reaps it.
 */
export default function globalTeardown() {
  const dir = e2eRunDir()
  try {
    removeTempDir(dir)
  } catch (error) {
    process.stderr.write(
      `[e2e] could not remove this run's temp folder ${dir}: ${error}\n`,
    )
  }
}
