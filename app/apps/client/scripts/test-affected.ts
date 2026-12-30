/**
 * A task's tests: the e2e specs and kept unit tests its changes touch
 * (test-run/selectAffected.ts), plus the @smoke set for a change no spec
 * covers. The whole suite is the release's (test-full.ts).
 *
 *   bun run test:affected [--base <ref>] [--list [--json]]   (from app/)
 *
 * Changed files: SF_CHANGED_FILES (Superfactory's test queue), else git
 * against --base (default: the merge-base with origin/main). The specs run in
 * parts, on lanes (full-run/runLanes.ts), one per worker: what the cores in
 * SF_TEST_WORKERS carry, fewer only while the machine is short; else
 * E2E_WORKERS, else what the machine's idle CPUs carry; never more than the
 * specs. Ports: TEST_PORT, else the task's own block,
 * and past its two servers the task's full-run range (full-run-port.ts). Each
 * part's log is in e2e-parts/.
 */
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

import { listSpecTests } from './e2e-shard/listSpecTests'
import { specSeconds } from './e2e-shard/specSeconds'
import { prepareRun } from './full-run/prepareRun'
import { runInParts } from './full-run/runInParts'
import { changedFiles } from './test-run/changedFiles'
import { ensureBuild } from './test-run/ensureBuild'
import { linesPerFile } from './test-run/linesPerFile'
import { listSpecFiles } from './test-run/listSpecFiles'
import { CLIENT_DIR, E2E_PREFIX } from './test-run/repoPaths'
import { runUnitSuites } from './test-run/runUnitSuites'
import { selectAffected } from './test-run/selectAffected'
import { smokeTestList } from './test-run/smokeTestList'
import { e2eWorkers, leastWorkers } from '../e2e/helpers/e2e-workers'
import { fullRunPort } from '../e2e/helpers/full-run-port'
import { WORKTREE_E2E_WORKERS } from '../e2e/helpers/task-port-block'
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

const linesOf = linesPerFile([
  ...specs.map((spec) => spec.slice(E2E_PREFIX.length)),
  ...smoke,
])
if (linesOf.size > 0) prepareRun()
let passed = await runUnitSuites(selection.unit)
if (linesOf.size > 0) {
  ensureBuild('client')
  // Beside the reports: Playwright empties test-results/ before it reads it.
  const listFile = `${CLIENT_DIR}e2e-affected-tests.txt`
  writeFileSync(listFile, `${[...linesOf.values()].flat().join('\n')}\n`)
  const listed = listSpecTests(CLIENT_DIR, ['--test-list', listFile])
  const firstPort = testPort()
  const share = Math.min(e2eWorkers(), listed.size)
  say(
    `[test] ${listed.size} spec file(s) on ${share} worker(s), from port ${firstPort}`,
  )
  const specsPassed = await runInParts({
    listed,
    seconds: specSeconds(listed, (file) => linesOf.get(file)?.[0] === file),
    linesOf: (file) => linesOf.get(file) ?? [file],
    limits: { least: leastWorkers(share), share, most: share },
    firstPort,
    sparePort: fullRunPort(),
    ownLanes: WORKTREE_E2E_WORKERS,
    retries: 1,
    args: [],
  })
  passed &&= specsPassed
} else if (selection.unit.size === 0) {
  say('[test] nothing to run')
}
process.exit(passed ? 0 : 1)
