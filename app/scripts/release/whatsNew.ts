#!/usr/bin/env bun
/**
 * The "What's new" window of a version (the release-notes skill): its notes,
 * and its videos, which go on the version's GitHub release: the hub copies
 * them from there, for the app.
 * scripts/release.sh runs each of these at its step:
 *
 *   bun app/scripts/release/whatsNew.ts check <version>    # before the bump
 *   bun app/scripts/release/whatsNew.ts upload <version>   # onto the draft
 *   bun app/scripts/release/whatsNew.ts released <version> # before promoting
 */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

import { RELEASE_REPO } from './releaseBuildEnv'
import { areNotesWritten, whatsNewProblem } from './whatsNewProblems'
import { RELEASE_FILES } from '../../apps/client/scripts/whats-new/videoFiles'
import { videosDir } from '../../apps/client/scripts/whats-new/videosDir'
import { readWrittenNotes } from '../written-notes-file'

const SKILL = '.claude/skills/release-notes/SKILL.md'

const [command, version = ''] = process.argv.slice(2)

function fail(message: string): never {
  process.stderr.write(`\nerror: ${message}\n`)
  process.exit(1)
}

const say = (text: string) => process.stdout.write(`${text}\n`)

const run = (bin: string, args: string[]) =>
  execFileSync(bin, args, {
    cwd: import.meta.dirname,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: 10 * 60_000,
  }).trim()

const gh = (args: string[]) => run('gh', [...args, '--repo', RELEASE_REPO])

/** The commits to write the notes from: those since the last release. */
function commitsSinceLastTag() {
  const describe = ['describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*']
  const lastTag = run('git', describe)
  const commits = run('git', [
    ...['log', '--no-merges', '--format=- %s'],
    `${lastTag}..HEAD`,
  ])
  return `The commits since ${lastTag}:\n\n${commits}`
}

function check() {
  const notes = readWrittenNotes()[version]
  if (!notes || !areNotesWritten(notes))
    fail(
      `no release notes for v${version} yet.\nWrite them in app/apps/client/src/features/release-notes/written-notes.json\n(${SKILL} says how), commit, then run this again.\n${commitsSinceLastTag()}`,
    )
  const problem = whatsNewProblem(version, notes)
  if (problem) fail(`v${version} is not ready: ${problem}\n(${SKILL})`)
}

function upload() {
  check()
  const files = RELEASE_FILES.map((name) => join(videosDir(version), name))
  gh(['release', 'upload', `v${version}`, ...files, '--clobber'])
  say(`v${version} has its "What's new" videos.`)
}

function released() {
  const names = ['--json', 'assets', '-q', '.assets[].name']
  const assets = gh(['release', 'view', `v${version}`, ...names]).split('\n')
  const missing = RELEASE_FILES.filter((name) => !assets.includes(name))
  if (missing.length)
    fail(
      `release v${version} lacks ${missing.join(', ')}: run bun app/scripts/release/whatsNew.ts upload ${version}`,
    )
}

const commands: Record<string, () => void> = { check, upload, released }
const chosen = commands[command ?? '']
if (!chosen || !version)
  fail('usage: whatsNew.ts <check|upload|released> <version>')
chosen()
