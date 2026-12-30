import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { REPO_ROOT } from '../scripts/test-run/repoPaths'

/**
 * Churches run the Bun that is tested: one version, named the same wherever
 * the app is installed, tested and built, and a release's scripts stop under
 * another (CH-453: the signed Mac app had a newer one than Windows, Linux and
 * GitHub's tests).
 */

const read = (path: string) => readFileSync(join(REPO_ROOT, path), 'utf8')
const { packageManager, devDependencies } = JSON.parse(read('app/package.json'))
const version = packageManager.replace('bun@', '')

test('every place that names Bun names the same version', () => {
  expect(version).toMatch(/^\d+\.\d+\.\d+$/)
  expect(devDependencies['bun-types']).toBe(version)
  expect(JSON.parse(read('package.json')).packageManager).toBe(packageManager)
  for (const image of [
    'app/apps/client/deploy/Dockerfile.public',
    'app/apps/landing/deploy/Dockerfile',
  ]) {
    expect(read(image), image).toContain(`oven/bun:${version}-alpine@sha256:`)
  }
})

test('under another Bun a release’s script stops, naming both versions', () => {
  const run = spawnSync(
    'bun',
    [
      '-e',
      "import { requireProjectBun } from './scripts/requireProjectBun'; requireProjectBun('0.0.1'); console.log('went on')",
    ],
    { cwd: join(REPO_ROOT, 'app'), encoding: 'utf8', timeout: 60_000 },
  )
  expect(run.status).not.toBe(0)
  expect(run.stdout).not.toContain('went on')
  expect(run.stderr).toMatch(/Bun \d+\.\d+\.\d+ runs this script/)
  expect(run.stderr).toContain('built with Bun 0.0.1')
})
