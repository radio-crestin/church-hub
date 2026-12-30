/**
 * The whole suite, for the release branch: every e2e spec (retried twice) and
 * every kept unit test, against builds made once and reused while their
 * sources stay the same (test-run/ensureBuild.ts).
 *
 *   bun run test:full [extra playwright args]   (from app/)
 *
 * The specs run in parts, on lanes (full-run/runLanes.ts): it starts with
 * what the cores in SF_TEST_WORKERS carry, else E2E_WORKERS lanes, else what
 * the machine's idle CPUs carry, and opens more while the machine is calm. Ports: TEST_PORT, else a
 * range of its own (full-run-port.ts). Each part's log is in e2e-parts/.
 */
import { mkdirSync, rmSync } from 'node:fs'

import { listSpecTests } from './e2e-shard/listSpecTests'
import { specSeconds } from './e2e-shard/specSeconds'
import { mergeParts } from './full-run/mergeParts'
import { PARTS_DIR } from './full-run/partsDir'
import { runLanes } from './full-run/runLanes'
import { UNIT_SUITES } from './test-run/affectedRules'
import { E2E_BUILDS } from './test-run/e2eBuilds'
import { CLIENT_DIR } from './test-run/repoPaths'
import { runQuietly } from './test-run/runQuietly'
import { runUnitSuites } from './test-run/runUnitSuites'
import { installBackendDependencies } from '../e2e/helpers/backend-dependencies'
import { buildAudioProcess } from '../e2e/helpers/build-audio-process'
import { e2eWorkers } from '../e2e/helpers/e2e-workers'
import { fullRunPort } from '../e2e/helpers/full-run-port'

/**
 * Specs that hold the app to milliseconds: beside others they'd time the
 * machine, so they run after them. The first round's two parts mostly wait,
 * and share it; the heavy jobs keep it busy, and have it alone.
 */
const TIMED_SPECS = [
  [
    /^resource-budgets\.spec\.ts$/,
    /^(relay-signalling-budget|mixing-meter-latency)\.spec\.ts$/,
  ],
  [/^remote-access-gone-devices\.spec\.ts$/],
  [/^slides-under-heavy-work\.api\.spec\.ts$/],
]

const args = process.argv.slice(2)
const started = Date.now()

// Asked to stop, it lets the parts close their servers and browsers and still
// reports what ran; asked twice, it dies at once.
const stop = new AbortController()
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => stop.abort())

// Nothing of an earlier run, whose reports must never pass for this one's.
for (const leftover of ['test-results', 'e2e-junit.xml', 'e2e-report.json'])
  rmSync(`${CLIENT_DIR}${leftover}`, { recursive: true, force: true })
rmSync(PARTS_DIR, { recursive: true, force: true })
mkdirSync(`${PARTS_DIR}blobs`, { recursive: true })

// Once, before any part: each would do it for itself, all at the same time.
installBackendDependencies()
buildAudioProcess()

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
if (stop.signal.aborted || !builds.every(Boolean)) process.exit(1)

const floor = e2eWorkers()
const firstPort = fullRunPort()
const total = [...listed.values()].reduce((sum, tests) => sum + tests, 0)
process.stdout.write(
  `[test] full e2e suite: ${total} tests in ${listed.size} files, on ${floor} lane(s) or more, from port ${firstPort}\n`,
)
const partsPassed = await runLanes({
  seconds: specSeconds(listed),
  timed: TIMED_SPECS,
  floor,
  firstPort,
  args,
  stop: stop.signal,
})
const complete = mergeParts(listed)
const unitPassed = await unitSuites
const passed = partsPassed && complete && unitPassed
process.stdout.write(
  `[test] full suite ${passed ? 'passed' : 'FAILED'} in ${Math.round((Date.now() - started) / 60_000)} min\n`,
)
process.exit(passed ? 0 : 1)
