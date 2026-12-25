/**
 * The whole suite, for the release branch: every e2e spec (retried twice) and
 * every kept unit test, against a client built once and reused while its
 * sources stay the same (test-run/ensureClientBuild.ts).
 *
 *   bun run test:full [extra playwright args]   (from app/)
 *
 * Workers: what the cores in SF_TEST_WORKERS carry, else E2E_WORKERS, else
 * what the machine's idle CPUs carry.
 * Ports: TEST_PORT, else the task's own block.
 */

import { UNIT_SUITES } from './test-run/affectedRules'
import { ensureClientBuild } from './test-run/ensureClientBuild'
import { freeWorkerCount } from './test-run/freeWorkerCount'
import { runPlaywright } from './test-run/runPlaywright'
import { runUnitSuites } from './test-run/runUnitSuites'
import { e2eWorkers } from '../e2e/helpers/e2e-workers'
import { testPort } from '../e2e/helpers/test-port'

const unitPassed = runUnitSuites(Object.values(UNIT_SUITES))
const port = testPort()
const workers = await freeWorkerCount(port, e2eWorkers())
ensureClientBuild()
process.stdout.write(
  `[test] full e2e suite on ${workers} worker(s), from port ${port}\n`,
)
const code = runPlaywright({
  args: process.argv.slice(2),
  workers,
  retries: 2,
  testPort: port,
})
process.exit(unitPassed && code === 0 ? 0 : 1)
