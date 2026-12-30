import { execFile } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { readWorkflow } from './helpers/workflow'
import { REPO_ROOT } from '../scripts/test-run/repoPaths'

/**
 * Nothing holds a release's run on GitHub for hours: an installer once hung
 * for 66 minutes while its packages' server didn't answer, until somebody
 * looked and cancelled the run.
 */

/** What a version's tag runs, and what tests it before. */
const RELEASE_WORKFLOWS = [
  'build-release.yml',
  'build-desktop.yml',
  'test.yml',
  'test-os.yml',
  'codeql.yml',
]

test('every job of a release that takes a machine has a time limit of its own', () => {
  const unlimited = RELEASE_WORKFLOWS.flatMap((file) =>
    Object.entries(readWorkflow(file).jobs as Record<string, object>)
      .filter(([, job]) => 'runs-on' in job && !('timeout-minutes' in job))
      .map(([name]) => `${file}: ${name}`),
  )
  expect(unlimited).toEqual([])
})

test('system packages are installed only through apt-retry.sh', () => {
  const folder = join(REPO_ROOT, '.github')
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.yml'))
    .map((file) => ({ file, text: readFileSync(join(folder, file), 'utf8') }))
  expect(files.length).toBeGreaterThan(RELEASE_WORKFLOWS.length)
  const direct = files.flatMap(({ file, text }) =>
    text
      .split('\n')
      .filter((line) => /apt-get |install-deps/.test(line))
      .filter((line) => !/^\s*#|apt-retry\.sh /.test(line))
      .map((line) => `${file}: ${line.trim()}`),
  )
  expect(direct).toEqual([])
})

/** Runs apt-retry.sh; `answers`: whether the packages’ server answers at each try. */
async function installWith(answers: boolean[]) {
  const folder = makeTempDir('church-hub-apt-')
  try {
    const bin = join(folder, 'bin')
    mkdirSync(bin)
    const standIn = (name: string, script: string) =>
      writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 })
    // Root's part of it, without touching this machine.
    standIn(
      'sudo',
      'case "$1" in env) exec "$@" ;; tee) cat >/dev/null ;; esac',
    )
    standIn(
      'apt-get',
      [
        '[ "$1" = install ] || exit 0',
        `echo try >> "${folder}/tries"`,
        `case " ${answers.flatMap((answer, i) => (answer ? [i + 1] : [])).join(' ')} " in`,
        `*" $(wc -l < "${folder}/tries" | tr -d ' ') "*) exit 0 ;;`,
        'esac',
        'exec sleep 60',
      ].join('\n'),
    )
    const exit = await new Promise<number>((resolve) => {
      execFile(
        'bash',
        [
          join(REPO_ROOT, '.github/scripts/apt-retry.sh'),
          'apt-get',
          'install',
          '-y',
          'some-package',
        ],
        {
          env: {
            ...process.env,
            PATH: `${bin}:${process.env.PATH}`,
            APT_TRY_SECONDS: '1',
          },
        },
        (error) => resolve(error ? Number(error.code) : 0),
      )
    })
    const tries = readFileSync(join(folder, 'tries'), 'utf8').split('\n').length
    return { exit, tries: tries - 1 }
  } finally {
    removeTempDir(folder)
  }
}

test('a package server that hangs is given up on and tried again, three times at most', async () => {
  test.skip(process.platform !== 'linux', 'apt is Linux’s')
  const [atOnce, onSecond, never] = await Promise.all([
    installWith([true]),
    installWith([false, true]),
    installWith([false, false, false, true]),
  ])
  expect({ atOnce, onSecond, never }).toEqual({
    atOnce: { exit: 0, tries: 1 },
    onSecond: { exit: 0, tries: 2 },
    never: { exit: 1, tries: 3 },
  })
})
