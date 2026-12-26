/**
 * A task's tests: the e2e specs and kept unit tests its changes touch
 * (test-run/selectAffected.ts), plus the @smoke set for a change no spec
 * covers. The whole suite is the release's (test-full.ts).
 *
 *   bun run test:affected [--base <ref>] [--list [--json]]   (from app/)
 *
 * Changed files: SF_CHANGED_FILES (Superfactory's test queue), else git
 * against --base (default: the merge-base with origin/main). Workers:
 * what the cores in SF_TEST_WORKERS carry, else E2E_WORKERS, else what the
 * machine's idle CPUs carry, never more than the specs. Ports: TEST_PORT, else the task's own block.
 */
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

import { changedFiles } from './test-run/changedFiles'
import { ensureClientBuild } from './test-run/ensureClientBuild'
import { freeWorkerCount } from './test-run/freeWorkerCount'
import { listSpecFiles } from './test-run/listSpecFiles'
import { CLIENT_DIR, E2E_PREFIX } from './test-run/repoPaths'
import { runPlaywright } from './test-run/runPlaywright'
import { runUnitSuites } from './test-run/runUnitSuites'
import { selectAffected } from './test-run/selectAffected'
import { smokeTestList } from './test-run/smokeTestList'
import { e2eWorkers } from '../e2e/helpers/e2e-workers'
import { testPort } from '../e2e/helpers/test-port'

const { values } = parseArgs({
  options: {
    base: { type: 'string' },
    list: { type: 'boolean', default: false },
    json: { type: 'boolean', default: false },
  },
})

const changed = changedFiles(values.base || undefined)
const selection = selectAffected(changed, listSpecFiles())
const smoke = selection.smoke.length > 0 ? smokeTestList() : []
const smokeFiles = [
  ...new Set(smoke.map((line) => line.split(' › ')[0] as string)),
]
const specs = [...selection.specs.keys()]

if (values.list && values.json) {
  const all = new Set([
    ...specs,
    ...smokeFiles.map((file) => `${E2E_PREFIX}${file}`),
  ])
  process.stdout.write(`${JSON.stringify([...all].sort())}\n`)
  process.exit(0)
}

const say = (line: string) => process.stdout.write(`${line}\n`)
say(`[test] ${changed.length} changed file(s)`)
for (const [spec, reasons] of selection.specs) {
  say(`  ${spec.slice(E2E_PREFIX.length)}  ← ${reasons.slice(0, 2).join('; ')}`)
}
if (smoke.length > 0) {
  say(
    `  @smoke (${smoke.length} tests) ← ${selection.smoke.slice(0, 5).join(', ')}${selection.smoke.length > 5 ? ', …' : ''}`,
  )
}
for (const suite of selection.unit) say(`  unit: ${suite.name}`)
if (selection.skipped.length > 0)
  say(`  no tests needed: ${selection.skipped.join(', ')}`)
if (values.list) process.exit(0)

const testList = [
  ...specs.map((spec) => spec.slice(E2E_PREFIX.length)),
  ...smoke,
]
let passed = runUnitSuites(selection.unit)
if (testList.length > 0) {
  // Beside the reports: Playwright empties test-results/ before it reads it.
  const listFile = `${CLIENT_DIR}e2e-affected-tests.txt`
  writeFileSync(listFile, `${testList.join('\n')}\n`)
  const port = testPort()
  const files = specs.length + smokeFiles.length
  const workers = await freeWorkerCount(port, Math.min(e2eWorkers(), files))
  ensureClientBuild()
  say(`[test] ${files} spec file(s) on ${workers} worker(s), from port ${port}`)
  const code = runPlaywright({
    args: ['--test-list', listFile],
    workers,
    retries: 1,
    testPort: port,
  })
  passed &&= code === 0
} else if (selection.unit.size === 0) {
  say('[test] nothing to run')
}
process.exit(passed ? 0 : 1)
