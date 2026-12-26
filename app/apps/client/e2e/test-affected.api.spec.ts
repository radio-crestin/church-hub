import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { E2E_BUILDS } from '../scripts/test-run/e2eBuilds'

/**
 * A task runs `bun run test:affected`: the specs its changes touch, the @smoke
 * set when no spec maps to a change, nothing for docs; the release runs the
 * whole suite. And the client is built once, until its sources change.
 */

const CLIENT = join(dirname(fileURLToPath(import.meta.url)), '..')
const E2E = 'app/apps/client/e2e/'

let dir: string
test.beforeAll(() => {
  dir = makeTempDir('church-hub-e2e-test-affected-')
})
test.afterAll(() => removeTempDir(dir))

/** The specs `test:affected --list --json` picks for `changed` (repo-relative paths). */
function affectedSpecs(changed: string[]): string[] {
  const list = join(dir, `changed-${changed.length}-${Date.now()}.txt`)
  writeFileSync(list, `${changed.join('\n')}\n`)
  const run = spawnSync(
    'bun',
    ['scripts/test-affected.ts', '--list', '--json'],
    {
      cwd: CLIENT,
      encoding: 'utf8',
      timeout: 120_000,
      env: { ...process.env, SF_CHANGED_FILES: list },
    },
  )
  expect(run.status, run.stderr).toBe(0)
  return JSON.parse(run.stdout) as string[]
}

/** The client build stamp, with `env` added to the environment. */
function buildStamp(env: Record<string, string>): string {
  const run = spawnSync(
    'bun',
    [
      '-e',
      "import { E2E_BUILDS } from './scripts/test-run/e2eBuilds'; import { e2eBuildStamp } from './scripts/test-run/e2eBuildStamp'; console.log(e2eBuildStamp(E2E_BUILDS.client))",
    ],
    {
      cwd: CLIENT,
      encoding: 'utf8',
      timeout: 60_000,
      env: { ...process.env, ...env },
    },
  )
  expect(run.status, run.stderr).toBe(0)
  return run.stdout.trim()
}

test.describe('test:affected', () => {
  test('a Bible component brings in the Bible specs, not the song library ones', () => {
    const specs = affectedSpecs([
      'app/apps/client/src/features/bible/components/BibleNavigationPanel.tsx',
    ])
    expect(specs).toContain(`${E2E}bible.spec.ts`)
    expect(specs).toContain(`${E2E}mobile-bible.spec.ts`)
    expect(specs).not.toContain(`${E2E}song-library-share.spec.ts`)
    expect(specs.length).toBeLessThan(30)
  })

  test('a changed spec runs itself', () => {
    expect(affectedSpecs([`${E2E}chat.spec.ts`])).toEqual([
      `${E2E}chat.spec.ts`,
    ])
  })

  test('docs and agent settings need no tests', () => {
    expect(
      affectedSpecs([
        'docs/test-machine.md',
        '.claude/rules/task-worktrees.md',
        'CLAUDE.md',
      ]),
    ).toEqual([])
  })

  test("a doc named like a feature, such as the README's screenshots, needs no tests", () => {
    expect(
      affectedSpecs([
        'docs/screenshots/bible.png',
        'docs/screenshots/backup.png',
      ]),
    ).toEqual([])
  })

  test('a change no spec maps to runs the @smoke set', () => {
    const specs = affectedSpecs(['app/apps/client/src/main.tsx'])
    expect(specs).toContain(`${E2E}smoke.spec.ts`)
    expect(specs.every((spec) => spec.endsWith('.spec.ts'))).toBe(true)
  })

  test('the client build is reused across ports, and redone for other build settings', () => {
    const stamp = buildStamp({})
    expect(buildStamp({ VITE_API_PORT: '1', VITE_SERVER_PORT: '2' })).toBe(
      stamp,
    )
    expect(buildStamp({ VITE_DEBUG: 'true-for-this-test' })).not.toBe(stamp)
  })

  test('every file the client reads from outside its folder redoes its build', () => {
    const sources = execFileSync(
      'git',
      ['ls-files', '--', 'src', ':(glob)*.ts'],
      { cwd: CLIENT, encoding: 'utf8' },
    )
      .split('\n')
      .filter((file) => /\.tsx?$/.test(file) && file !== 'playwright.config.ts')
    const outside = new Set(
      sources.flatMap((file) =>
        [
          ...readFileSync(join(CLIENT, file), 'utf8').matchAll(
            /(?:\bfrom |\bimport[ (]|new URL\(\s*)['"](\.\.?\/[^'"]+)['"]/g,
          ),
        ]
          .map(([, path]) =>
            posix.join('app/apps/client', posix.dirname(file), path as string),
          )
          .filter((path) => !path.startsWith('app/apps/client/')),
      ),
    )
    expect(outside.size).toBeGreaterThan(0)
    const { inputs } = E2E_BUILDS.client
    expect(
      [...outside].filter(
        (path) =>
          !inputs.some(
            (input) => path === input || path.startsWith(`${input}/`),
          ),
      ),
    ).toEqual([])
  })
})
