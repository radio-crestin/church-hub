import { expect, test } from '@playwright/test'

import { readWorkflow } from './helpers/workflow'
import {
  type TestJob,
  testedEverywhere,
} from '../../../scripts/release/testedEverywhere'

/**
 * T-473: a version isn't tested twice when its exact files already passed on
 * GitHub. That pass counts only when every part of every system passed.
 */

const passed = (name: string): TestJob => ({ name, conclusion: 'success' })
const skipped = (name: string): TestJob => ({ name, conclusion: 'skipped' })
const suite = (parts: Record<string, number>): TestJob[] => [
  ...Object.entries(parts).flatMap(([system, total]) =>
    Array.from({ length: total }, (_, i) =>
      passed(`system / E2E (${system}, ${i + 1}/${total})`),
    ),
  ),
  passed('system / Release build smoke (macos-15-intel)'),
  passed('Kept unit tests (sync merge, backend)'),
]
const PARTS = { 'ubuntu-latest': 3, 'macos-latest': 2, 'windows-latest': 3 }

test('the whole suite, passed on every system, counts', () => {
  expect(testedEverywhere(suite(PARTS))).toBe(true)
  // There, not run: the Intel Mac's e2e, and the start of the compiled server
  // where an e2e part does it. GitHub may leave a skipped job's name unfilled.
  for (const name of [
    'system (macos-15-intel, [1], false) / E2E (${{ inputs.os }}, 1)',
    'system (ubuntu-latest, [1,2,3], true) / Release build smoke (${{ inputs.os }})',
  ]) {
    expect(testedEverywhere([...suite(PARTS), skipped(name)]), name).toBe(true)
    for (const conclusion of ['failure', 'cancelled', null])
      expect(
        testedEverywhere([...suite(PARTS), { name, conclusion }]),
        `${name}: ${conclusion}`,
      ).toBe(false)
  }
})

test('it never counts with any one job missing, failed, skipped or without a machine', () => {
  const jobs = suite(PARTS)
  for (const [index, job] of jobs.entries()) {
    const others = jobs.toSpliced(index, 1)
    expect(testedEverywhere(others), `without ${job.name}`).toBe(false)
    for (const conclusion of ['failure', 'cancelled', 'skipped', null])
      expect(
        testedEverywhere([...others, { ...job, conclusion }]),
        `${job.name}: ${conclusion}`,
      ).toBe(false)
  }
  expect(testedEverywhere([])).toBe(false)
})

test('a version is made only when its tests passed: here, or in the run found', () => {
  const RESULTS = ['success', 'failure', 'cancelled', 'skipped']
  const condition = readWorkflow('build-release.yml').jobs['create-release'].if
  const goesOn = new Function(
    'needs',
    'github',
    'cancelled',
    `return ${condition}`,
  )
  const github = { actor: 'owner', triggering_actor: 'owner' }
  for (const tested of RESULTS)
    for (const run of ['', '123'])
      for (const result of RESULTS) {
        const needs = {
          tested: { result: tested, outputs: { run } },
          test: { result },
        }
        expect(
          goesOn(needs, github, () => false),
          `lookup ${tested}, run "${run}", tests ${result}`,
        ).toBe(
          tested === 'success' &&
            (result === 'success' || (result === 'skipped' && run !== '')),
        )
      }
})

test('an unsaved report never fails a part, and a failed test always does', () => {
  const { jobs } = readWorkflow('test-os.yml')
  const uploads = jobs.e2e.steps.filter((step) =>
    step.uses?.startsWith('actions/upload-artifact@'),
  )
  expect(uploads.length).toBeGreaterThan(0)
  for (const step of uploads)
    expect(step['continue-on-error'], step.name).toBe(true)

  for (const job of Object.values(jobs))
    expect(job['continue-on-error']).toBeUndefined()
  const steps = Object.values(jobs).flatMap((job) => job.steps)
  for (const check of ['playwright test', 'smoke:sidecar']) {
    const runs = steps.filter((step) => step.run?.includes(check))
    expect(runs.length, check).toBeGreaterThan(0)
    for (const step of runs)
      expect(step['continue-on-error'], step.name).toBeUndefined()
  }
})

test('the tests GitHub runs are the whole suite, on every system', () => {
  // The jobs test.yml starts, named as GitHub names them: those that run passed.
  const { matrix } = readWorkflow('test.yml').jobs.system.strategy
  const jobs = matrix.include.flatMap(({ os, parts, e2e }) => {
    const caller = `system (${os}, ${parts}, ${e2e})`
    const numbers = JSON.parse(parts) as number[]
    return [
      (e2e ? skipped : passed)(`${caller} / Release build smoke (${os})`),
      ...(e2e ? numbers : []).map((part) =>
        passed(`${caller} / E2E (${os}, ${part}/${numbers.length})`),
      ),
    ]
  })
  expect(
    testedEverywhere([
      ...jobs,
      passed('Kept unit tests (sync merge, backend)'),
    ]),
  ).toBe(true)
})

test('the first part starts the compiled server, also after a failed test', () => {
  const { steps } = readWorkflow('test-os.yml').jobs.e2e
  const check = steps.find((step) => step.run?.includes('smoke:sidecar'))
  const runs = new Function(
    'matrix',
    'cancelled',
    'success',
    `return ${check?.if?.replace(/^\$\{\{|\}\}$/g, '') ?? 'success()'}`,
  )
  const afterFailedTest = (part: number) =>
    runs(
      { part },
      () => false,
      () => false,
    )
  expect(check, 'no step starts the compiled server').toBeDefined()
  expect(afterFailedTest(1)).toBe(true)
  // Once per system is enough.
  expect(afterFailedTest(2)).toBe(false)
})
