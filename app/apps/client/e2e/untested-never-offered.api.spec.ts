import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { readWorkflow } from './helpers/workflow'
import { REPO_ROOT } from '../scripts/test-run/repoPaths'

/**
 * T-487: a version is published as a pre-release without waiting for GitHub's
 * full tests, and is offered to churches only once they passed on exactly its
 * files: `release.sh promote` refuses it, and marked Latest on GitHub's page
 * it is put back. GitHub is stood in: no real version is ever touched.
 */

test.skip(
  process.platform === 'win32',
  'release.sh and the release workflows run on macOS and Linux',
)

const TAG = 'v99.0.0'
const THESE_FILES = 'a'.repeat(40)
const OTHER_FILES = 'b'.repeat(40)

const run = (changes: object = {}) => ({
  id: 7,
  path: '.github/workflows/test.yml',
  html_url: 'https://github.com/the-run',
  event: 'workflow_dispatch',
  status: 'completed',
  conclusion: 'success',
  head_commit: { tree_id: THESE_FILES },
  head_repository: { full_name: 'radio-crestin/church-hub' },
  ...changes,
})
const jobs = (conclusionOfLast = 'success') => {
  const names = [
    'Kept unit tests (sync merge, backend)',
    'system / Release build smoke (macos-15-intel)',
    ...['ubuntu-latest', 'windows-latest', 'macos-latest'].map(
      (system) => `system / E2E (${system}, 1/1)`,
    ),
  ]
  return names.map((name, i) => ({
    name,
    conclusion: i === names.length - 1 ? conclusionOfLast : 'success',
  }))
}

const FAILED = { conclusion: 'failure' }
const ELSEWHERE = { head_commit: { tree_id: OTHER_FILES } }
const FROM_A_FORK = { head_repository: { full_name: 'someone/church-hub' } }

/** What GitHub knows of the tests, and what whoever is refused is told. */
const UNTESTED = {
  'no run': { runs: [], why: 'never ran on exactly its files' },
  'a run still going': {
    runs: [run({ status: 'in_progress', conclusion: null })],
    why: 'are still running on its files: https://github.com/the-run',
  },
  'a failed run': {
    runs: [run(FAILED)],
    why: 'did not all pass on its files: https://github.com/the-run',
  },
  'a green run on other files': {
    runs: [run(ELSEWHERE)],
    why: 'never ran on exactly its files',
  },
  'a failed run, and a green one on other files': {
    runs: [run(ELSEWHERE), run(FAILED)],
    why: 'did not all pass on its files',
  },
  'a green run that left a part out': {
    runs: [run()],
    jobs: jobs('skipped'),
    why: 'did not all pass on its files',
  },
  "a green run of someone else's copy": {
    runs: [run(FROM_A_FORK)],
    why: 'never ran on exactly its files',
  },
  'GitHub not answering': { runs: null, why: '' },
}
const TESTED = {
  'a green run': [run()],
  'a green run before a failed one': [run(FAILED), run()],
  'a green run on the second page': [
    ...Array.from({ length: 100 }, () => run(ELSEWHERE)),
    run(),
  ],
}

let dir: string
let calls: string

test.beforeAll(() => {
  dir = makeTempDir('church-hub-untested-')
  calls = join(dir, 'calls')
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  const standIn = (name: string, script: string) =>
    writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 })
  // origin/main's version, and the one the hub and GitHub then offer.
  standIn('git', `case "$*" in *show*) echo '"version": "99.0.0"' ;; esac`)
  standIn('curl', `echo '"version": "99.0.0"'`)
  standIn(
    'gh',
    `echo "$*" >> '${calls}'
cd '${dir}'
case "$*" in
  *commits/tags/${TAG}) cat tag.json ;;
  *workflows/test.yml/runs*) cat runs.json ;;
  *actions/runs/7/jobs*) cat jobs.json ;;
  *releases/tags/${TAG}) cat release.json ;;
  *isDraft,isPrerelease,assets*) cat state ;;
  *'--json isDraft '*) cat draft ;;
  *'--json assets -q'*) cat names ;;
  *'--json assets'*) echo '{"assets":[]}' ;;
  *'contents/Casks/'*) echo '{"sha":"1","content":""}' ;;
esac`,
  )
  const file = (name: string, content: unknown) =>
    writeFileSync(join(dir, name), JSON.stringify(content))
  file('tag.json', [{ commit: { tree: { sha: THESE_FILES } } }])
  const dmgs = ['arm64', 'x64'].map((arch) => ({
    name: `church-hub-macos-${arch}-v-99.0.0.dmg`,
    digest: `sha256:${'c'.repeat(64)}`,
    uploader: { login: 'owner', type: 'User' },
  }))
  file('release.json', { assets: dmgs })
  writeFileSync(
    join(dir, 'names'),
    [
      ...dmgs.map(({ name }) => name),
      'church-hub-windows-x64-v-99.0.0.exe',
      'latest.json',
    ].join('\n'),
  )
})
test.afterAll(() => removeTempDir(dir))

/** GitHub, with these runs of the full tests (null: it doesn't answer). */
function github(runs: object[] | null, runJobs: object[] = jobs()) {
  rmSync(calls, { force: true })
  rmSync(join(dir, 'runs.json'), { force: true })
  const pages = []
  for (let i = 0; i === 0 || i < (runs?.length ?? 0); i += 100)
    pages.push({ workflow_runs: runs?.slice(i, i + 100) })
  if (runs) writeFileSync(join(dir, 'runs.json'), JSON.stringify(pages))
  writeFileSync(join(dir, 'jobs.json'), JSON.stringify([{ jobs: runJobs }]))
}

/** Runs it with the stand-ins: its exit code, its words, what GitHub was asked to change. */
function bash(args: string[], input = '') {
  const { status, stdout, stderr } = spawnSync('bash', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    input,
    timeout: 60_000,
    env: {
      ...process.env,
      PATH: `${join(dir, 'bin')}:${process.env.PATH}`,
      RELEASE_NOTES: 'commits',
      GITHUB_REPOSITORY: 'radio-crestin/church-hub',
      GITHUB_STEP_SUMMARY: join(dir, 'summary'),
      REPO: 'radio-crestin/church-hub',
      TAG,
    },
  })
  const asked = existsSync(calls) ? readFileSync(calls, 'utf8').split('\n') : []
  return {
    status,
    said: stdout + stderr,
    changes: asked.filter((call) =>
      /^(release (edit|upload|create|delete)|workflow run)|--method/.test(call),
    ),
  }
}

const promote = (state: string) => {
  writeFileSync(join(dir, 'state'), state)
  return bash([join(REPO_ROOT, 'scripts/release.sh'), 'promote'], 'y\n')
}
const PRE_RELEASE = 'false true true'
const LATEST = 'false false true'

for (const [what, { runs, why, ...other }] of Object.entries(UNTESTED))
  test(`${what}: promote changes nothing, and Latest on GitHub's page is taken back`, () => {
    for (const state of [PRE_RELEASE, LATEST]) {
      github(runs, 'jobs' in other ? other.jobs : undefined)
      const { status, said, changes } = promote(state)
      expect(status, said).not.toBe(0)
      expect(changes).toEqual([])
      expect(said).toContain(why)
      if (runs)
        expect(said).toContain(
          `gh workflow run test.yml --repo radio-crestin/church-hub --ref ${TAG}`,
        )
    }

    github(runs, 'jobs' in other ? other.jobs : undefined)
    expect(markedLatest()).toEqual([
      `release edit ${TAG} --repo radio-crestin/church-hub --prerelease --latest=false`,
    ])
  })

for (const [what, runs] of Object.entries(TESTED))
  test(`${what}: promote makes it Latest, and it stays so`, () => {
    github(runs)
    const { status, said, changes } = promote(PRE_RELEASE)
    expect(status, said).toBe(0)
    expect(changes[0]).toBe(
      `release edit ${TAG} --repo radio-crestin/church-hub --prerelease=false --latest`,
    )
    github(runs)
    expect(markedLatest()).toEqual([])
  })

/** What GitHub is asked to change by guard-latest.yml's own steps, run as GitHub runs them. */
function markedLatest(): string[] {
  const { on, jobs } = readWorkflow('guard-latest.yml')
  expect(on.release?.types).toEqual(['released'])
  const [check, putBack] = jobs.guard.steps.filter(({ run }) => run)
  const checked = bash(['-e', '-c', check.run as string])
  const goesOn = new Function('always', 'steps', `return ${putBack.if}`)
  const outcomes = { success: false, failure: true, skipped: true }
  for (const [outcome, expected] of Object.entries(outcomes))
    expect(
      goesOn(() => true, { [check.id as string]: { outcome } }),
      outcome,
    ).toBe(expected)
  if (checked.status === 0) return checked.changes
  return bash(['-e', '-c', putBack.run as string]).changes
}

test('publishing waits for CodeQL and for no full tests, and is always a pre-release', () => {
  const { jobs } = readWorkflow('build-release.yml')
  const waitsFor = (name: string): string[] =>
    (jobs[name].needs ?? []).flatMap((need) => [need, ...waitsFor(need)])
  const before = waitsFor('updater-manifest')
  expect(before).toEqual(expect.arrayContaining(['build', 'codeql']))
  for (const name of [...before, 'updater-manifest'])
    expect(jobs[name].uses ?? '', name).not.toContain('test')
  for (const name of Object.keys(jobs))
    expect(waitsFor(name), name).not.toContain('full-tests')

  const publish = jobs['updater-manifest'].steps.at(-1)?.run as string
  github([])
  writeFileSync(join(dir, 'draft'), 'true')
  expect(bash(['-e', '-c', publish]).changes).toEqual([
    `release edit ${TAG} --repo radio-crestin/church-hub --draft=false --prerelease --latest=false`,
  ])
  // Run again once it is out: a promoted version isn't taken from churches.
  github([])
  writeFileSync(join(dir, 'draft'), 'false')
  expect(bash(['-e', '-c', publish]).changes).toEqual([])
})

test('once it is out, the full tests start on its tag, unless its files passed already', () => {
  const job = readWorkflow('build-release.yml').jobs['full-tests']
  expect(job.needs).toEqual(['updater-manifest'])
  // Not starting them never turns the publishing red.
  expect(job['continue-on-error']).toBe(true)
  const start = job.steps.at(-1)?.run as string
  github([run(ELSEWHERE)])
  expect(bash(['-e', '-c', start]).changes).toEqual([
    `workflow run test.yml --repo radio-crestin/church-hub --ref ${TAG}`,
  ])
  github([run()])
  expect(bash(['-e', '-c', start]).changes).toEqual([])
  // GitHub takes such a start only from a workflow that names it.
  expect(readWorkflow('test.yml').on).toHaveProperty('workflow_dispatch')
})
