import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { readWorkflow } from './helpers/workflow'
import { REPO_ROOT } from '../scripts/test-run/repoPaths'

/**
 * T-470: a version is made on a branch, merged into main as one commit and
 * tagged there. Its list of changes, written from the branch's commits, stays
 * as it was published: making it again after the tag gave one line, changed
 * main and put the next version in conflict.
 */

const CONF = 'app/tauri/tauri.conf.json'
const FEATURE = 'app/apps/client/src/features/release-notes'
const JSON_FILE = `${FEATURE}/changelog.generated.json`
const FILES = ['CHANGELOG.md', JSON_FILE]

let repo: string
const git = (...args: string[]) =>
  execFileSync(
    'git',
    [
      ...['-c', 'user.name=Test', '-c', 'user.email=test@example.com'],
      ...['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null'],
      ...['-c', 'core.autocrlf=false', ...args],
    ],
    { cwd: repo, encoding: 'utf8', timeout: 30_000 },
  ).trim()

const write = (file: string, text: string) => {
  mkdirSync(dirname(join(repo, file)), { recursive: true })
  writeFileSync(join(repo, file), text)
}
const read = (file: string) => readFileSync(join(repo, file), 'utf8')

const commit = (subject: string) => {
  git('add', '-A')
  git('commit', '--allow-empty', '-m', subject)
}
const generate = () =>
  execFileSync('bun', ['app/scripts/generate-changelog.ts'], {
    cwd: repo,
    env: {
      ...process.env,
      CHURCH_HUB_WRITTEN_NOTES_FILE: join(repo, 'none.json'),
    },
    timeout: 60_000,
  })

/** As a release does it: work and bump on a branch, one commit on main. */
function mergeVersion(version: string, commits: string[]) {
  git('switch', '-c', `release-${version}`)
  for (const subject of commits) commit(subject)
  write(CONF, JSON.stringify({ version }))
  generate()
  commit(`chore: bump version to ${version}`)
  git('switch', 'main')
  git('merge', '--squash', `release-${version}`)
  git('commit', '-m', `Release v${version} (#1)`)
}

const messagesOf = (version: string) => {
  const versions = JSON.parse(read(JSON_FILE)) as {
    version: string
    features: { message: string }[]
    bugFixes: { message: string }[]
    changes: { message: string }[]
  }[]
  const notes = versions.find((v) => v.version === version)
  if (!notes) return undefined
  return [...notes.features, ...notes.bugFixes, ...notes.changes].map(
    (entry) => entry.message,
  )
}

test.beforeEach(() => {
  repo = makeTempDir('church-hub-e2e-changelog-')
  git('init', '--initial-branch=main')
  for (const path of [
    'app/scripts/generate-changelog.ts',
    'app/scripts/written-notes-file.ts',
    `${FEATURE}/service/writtenNotesBlock.ts`,
    `${FEATURE}/types.ts`,
  ])
    cpSync(join(REPO_ROOT, path), join(repo, path), { recursive: true })
  write(CONF, JSON.stringify({ version: '1.0.0' }))
  commit('feat: the first version')
  git('tag', 'v1.0.0')
})
test.afterEach(() => removeTempDir(repo))

test('a published version keeps its full list: made again after its tag, nothing changes on main', () => {
  mergeVersion('1.1.0', [
    'feat: songs by number',
    'fix: a verse was cut',
    'docs: update version table',
  ])
  const published = FILES.map(read)
  git('tag', 'v1.1.0')

  generate()

  expect(FILES.map(read)).toEqual(published)
  expect(messagesOf('1.1.0')).toEqual([
    'songs by number',
    'a verse was cut',
    'update version table',
  ])
})

test('the next version adds its own list and leaves the earlier ones, even where main lost them', () => {
  mergeVersion('1.1.0', ['feat: songs by number', 'fix: a verse was cut'])
  git('tag', 'v1.1.0')
  // As GitHub left main after v0.1.122.
  write(JSON_FILE, '[]\n')
  commit('chore: sync version to v1.1.0 [skip ci]')

  mergeVersion('1.2.0', ['feat: a clock'])

  expect(messagesOf('1.2.0')).toEqual(['a clock'])
  expect(messagesOf('1.1.0')).toEqual(['songs by number', 'a verse was cut'])
  expect(messagesOf('1.0.0')).toEqual(['the first version'])
})

test('a version tagged without its list gets one from its commits', () => {
  commit('feat: tagged on GitHub')
  git('tag', 'v1.1.0')
  write(CONF, JSON.stringify({ version: '1.1.0' }))
  generate()
  expect(messagesOf('1.1.0')).toEqual(['tagged on GitHub'])
})

test("GitHub's last step after publishing leaves main as the version brought it", () => {
  test.skip(process.platform !== 'linux', 'that step only runs on Linux')
  mergeVersion('1.1.0', ['feat: songs by number', 'fix: a verse was cut'])
  git('tag', 'v1.1.0')
  const merged = git('rev-parse', 'HEAD')

  // The workflow's own commands; a push would fail here, with nowhere to go.
  const { steps } = readWorkflow('build-release.yml').jobs['sync-version-back']
  const commands = steps.flatMap((step) => step.run ?? [])
  expect(commands.length).toBeGreaterThan(0)
  for (const command of commands)
    execFileSync('bash', ['-eo', 'pipefail', '-c', command], {
      cwd: repo,
      env: {
        ...process.env,
        GITHUB_REF: 'refs/tags/v1.1.0',
        CHURCH_HUB_WRITTEN_NOTES_FILE: join(repo, 'none.json'),
      },
      timeout: 60_000,
    })

  expect(git('rev-parse', 'HEAD')).toBe(merged)
  expect(git('status', '--porcelain')).toBe('')
})
