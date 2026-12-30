import { expect, test } from '@playwright/test'

import {
  type TestJob,
  testedEverywhere,
} from '../../../scripts/release/testedEverywhere'

/**
 * T-473: a version isn't tested twice when its exact files already passed on
 * GitHub. That pass counts only when every part of every system passed.
 */

const passed = (name: string): TestJob => ({ name, conclusion: 'success' })
const suite = (parts: Record<string, number>): TestJob[] => [
  ...Object.entries(parts).flatMap(([system, total]) =>
    Array.from({ length: total }, (_, i) =>
      passed(`system / E2E (${system}, ${i + 1}/${total})`),
    ),
  ),
  ...['ubuntu-latest', 'macos-latest', 'windows-latest', 'macos-15-intel'].map(
    (system) => passed(`system / Release build smoke (${system})`),
  ),
  passed('Kept unit tests (sync merge, backend)'),
]
const PARTS = { 'ubuntu-latest': 3, 'macos-latest': 2, 'windows-latest': 3 }

test('the whole suite, passed on every system, counts', () => {
  expect(testedEverywhere(suite(PARTS))).toBe(true)
  // The Intel Mac only starts the compiled server.
  const intel = (conclusion: string) => ({
    name: 'system (macos-15-intel, [1], false) / E2E (${{ inputs.os }}, 1)',
    conclusion,
  })
  expect(testedEverywhere([...suite(PARTS), intel('skipped')])).toBe(true)
  expect(testedEverywhere([...suite(PARTS), intel('failure')])).toBe(false)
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
