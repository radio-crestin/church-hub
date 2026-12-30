/**
 * The whole suite, for the release branch: every e2e spec (retried twice) and
 * every kept unit test, against builds made once and reused while their
 * sources stay the same (test-run/ensureBuild.ts).
 *
 *   bun run test:full [extra playwright args]   (from app/)
 *
 * The specs run in parts, on lanes (full-run/runLanes.ts): it starts with
 * what the cores in SF_TEST_WORKERS carry, else E2E_WORKERS lanes, else what
 * the machine's idle CPUs carry, opens more while the machine is calm and
 * fewer than the queue's share while it is short. Ports: TEST_PORT, else a
 * range of its own (full-run-port.ts). Each part's log is in e2e-parts/.
 */
import { availableParallelism } from 'node:os'

import { listSpecTests } from './e2e-shard/listSpecTests'
import { specSeconds } from './e2e-shard/specSeconds'
import { prepareRun } from './full-run/prepareRun'
import { runInParts } from './full-run/runInParts'
import { UNIT_SUITES } from './test-run/affectedRules'
import { E2E_BUILDS } from './test-run/e2eBuilds'
import { CLIENT_DIR } from './test-run/repoPaths'
import { runQuietly } from './test-run/runQuietly'
import { runUnitSuites } from './test-run/runUnitSuites'
import {
  CPUS_PER_WORKER,
  e2eWorkers,
  leastWorkers,
} from '../e2e/helpers/e2e-workers'
import { fullRunPort } from '../e2e/helpers/full-run-port'

const args = process.argv.slice(2)
const started = Date.now()

prepareRun()
const listed = listSpecTests(CLIENT_DIR, args)
const unitSuites = runUnitSuites(Object.values(UNIT_SUITES))
const builds = await Promise.all(
  Object.keys(E2E_BUILDS).map((name) =>
    runQuietly({
      name: `the ${name} build`,
      command: ['bun', 'scripts/ensure-client-build.ts', name],
      cwd: CLIENT_DIR,
    }),
  ),
)
if (!builds.every(Boolean)) process.exit(1)

const share = e2eWorkers()
const firstPort = fullRunPort()
const total = [...listed.values()].reduce((sum, tests) => sum + tests, 0)
process.stdout.write(
  `[test] full e2e suite: ${total} tests in ${listed.size} files, on ${share} lane(s) or more, from port ${firstPort}\n`,
)
const specsPassed = await runInParts({
  listed,
  seconds: specSeconds(listed),
  linesOf: (file) => [file],
  limits: {
    least: leastWorkers(share),
    share,
    most: Math.max(share, Math.floor(availableParallelism() / CPUS_PER_WORKER)),
  },
  firstPort,
  ownLanes: 0,
  retries: 2,
  args,
})
const unitPassed = await unitSuites
const passed = specsPassed && unitPassed
process.stdout.write(
  `[test] full suite ${passed ? 'passed' : 'FAILED'} in ${Math.round((Date.now() - started) / 60_000)} min\n`,
)
process.exit(passed ? 0 : 1)
