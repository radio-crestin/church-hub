import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { WORKERS_DECIDED } from './helpers/e2e-workers'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { E2E_BUILDS } from '../scripts/test-run/e2eBuilds'
import { CLIENT_DIR, REPO_ROOT } from '../scripts/test-run/repoPaths'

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

/** What `code` prints, run in the client's folder with `env` added to the environment. */
function printed(code: string, env: Record<string, string>): string {
  const run = spawnSync('bun', ['-e', code], {
    cwd: CLIENT,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, ...env },
  })
  expect(run.status, run.stderr).toBe(0)
  return run.stdout.trim()
}

/** The client build stamp, with `env` added to the environment. */
const buildStamp = (env: Record<string, string>) =>
  printed(
    "import { E2E_BUILDS } from './scripts/test-run/e2eBuilds'; import { e2eBuildStamp } from './scripts/test-run/e2eBuildStamp'; console.log(e2eBuildStamp(E2E_BUILDS.client))",
    env,
  )

/** This suite's own count and worker, which would answer for a run of its own. */
const UNDECIDED = {
  [WORKERS_DECIDED]: '',
  TEST_PARALLEL_INDEX: '',
  SF_TEST_WORKERS: '',
  E2E_WORKERS: '',
  GITHUB_ACTIONS: '',
}

/** How many workers a new run gets, and how many a process it starts then counts. */
function workerCounts(env: Record<string, string>): [number, number] {
  const counts = printed(
    "import { SERVER_COUNT } from './playwright.config'; import { e2eWorkers } from './e2e/helpers/e2e-workers'; console.log(JSON.stringify([SERVER_COUNT, e2eWorkers()]))",
    { ...UNDECIDED, ...env },
  )
  return JSON.parse(counts) as [number, number]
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

  test("a page's loader brings in the page-speed spec beside its feature's own", () => {
    const specs = affectedSpecs([
      'app/apps/client/src/features/church-videos/loaders/warmVideosPage.ts',
    ])
    expect(specs).toContain(`${E2E}instant-pages.spec.ts`)
    expect(specs).toContain(`${E2E}church-videos.spec.ts`)
  })

  test('the door and the connection of other devices bring in every spec that asks from one, whatever its name', () => {
    for (const changed of [
      'app/apps/server/src/http/lan-door/lanDoor.ts',
      'app/apps/server/src/service/remote-access/tunnelSession.ts',
      'app/apps/client/src/features/direct-link/service/openComputerTunnel.ts',
    ]) {
      const specs = affectedSpecs([changed])
      expect(specs).toContain(`${E2E}phone-sleeps-in-background.spec.ts`)
      expect(specs).toContain(`${E2E}livestream-youtube-state.spec.ts`)
      expect(specs).toContain(`${E2E}lan-door.api.spec.ts`)
      expect(specs).not.toContain(`${E2E}bible.spec.ts`)
    }
  })

  test('a changed side panel runs the specs that open it, whatever they are named after', () => {
    const FEATURES = 'app/apps/client/src/features/'
    for (const [file, specs] of [
      [
        'schedules/components/SchedulePanel.tsx',
        [
          'bookmarks-to-schedule',
          'bookmark-drag-to-program',
          'dialog-escape',
          'schedule-panel-presenting',
          'schedule-sung-marks-setting',
          'program-gama',
        ],
      ],
      [
        'bible/components/BibleBookmarksPanel.tsx',
        ['mixing-sections-fill-space', 'bible-bookmarks'],
      ],
      [
        'workspace/components/Workspace.tsx',
        ['stacked-layout', 'mixing-mixer-groups', 'workspace-section-bar'],
      ],
    ] as const)
      expect(affectedSpecs([`${FEATURES}${file}`]), file).toEqual(
        expect.arrayContaining(specs.map((name) => `${E2E}${name}.spec.ts`)),
      )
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

  test('a file a build is told to read is one of its inputs', () => {
    const files = Object.values(E2E_BUILDS).flatMap(({ env, inputs }) =>
      Object.values(env)
        .filter(
          (value) => value.startsWith(CLIENT_DIR) && value.endsWith('.json'),
        )
        .map((file) => ({
          file,
          input: inputs.includes(file.slice(REPO_ROOT.length)),
        })),
    )
    expect(files).toHaveLength(2)
    expect(files.filter(({ input }) => !input)).toEqual([])
  })

  test('the queue gives CPU cores, about three to a worker; every process of a run counts the same workers', () => {
    expect(workerCounts({ SF_TEST_WORKERS: '1' })).toEqual([1, 1])
    expect(workerCounts({ SF_TEST_WORKERS: '2' })).toEqual([1, 1])
    // However busy the machine is: the cores are the run's own.
    expect(workerCounts({ SF_TEST_WORKERS: '6' })).toEqual([2, 2])
    expect(workerCounts({ SF_TEST_WORKERS: '24' })).toEqual([8, 8])
    // A number of workers stays one.
    expect(workerCounts({ E2E_WORKERS: '2' })).toEqual([2, 2])
  })

  test("GitHub's machines run two tests at once, whatever load the job's own build left", () => {
    expect(workerCounts({ GITHUB_ACTIONS: 'true' })).toEqual([2, 2])
  })
})
