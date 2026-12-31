import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { readActionSteps } from './helpers/workflow'
import { hostTargetTriple } from '../../server/src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'
import { audioProcessFile } from '../../server/src/service/mixing/audio/audioProcessFile'
import { pluginHostFile } from '../../server/src/service/mixing/audio/pluginHostFile'
import { REPO_ROOT } from '../scripts/test-run/repoPaths'

/**
 * On GitHub one job builds the audio programs and the others take them from
 * it. What they take may put those two programs in app/tauri/bin, and nothing
 * anywhere else in the checkout, whose scripts the job goes on to run.
 */

const PROGRAMS = [audioProcessFile, pluginHostFile].map((file) =>
  file(hostTargetTriple()),
)

test.skip(
  process.platform === 'win32',
  'the action’s steps run in GitHub’s own Git Bash on Windows, in each of its test parts',
)

let folder: string
let checkout: string
let bin: string

test.beforeEach(() => {
  folder = makeTempDir('church-hub-audio-programs-')
  checkout = join(folder, 'checkout')
  bin = join(checkout, 'app/tauri/bin')
  mkdirSync(bin, { recursive: true })
  symlinkSync(join(REPO_ROOT, 'app/apps'), join(checkout, 'app/apps'))
  for (const program of PROGRAMS) {
    writeFileSync(join(bin, program), `built: ${program}`, { mode: 0o755 })
  }
})
test.afterEach(() => removeTempDir(folder))

/** Runs the action's own step in that checkout, as GitHub does. */
function runStep(name: string) {
  const step = readActionSteps('audio-programs').find((s) => s.name === name)
  expect(step?.run, `the action has a step "${name}"`).toBeTruthy()
  return spawnSync('bash', ['-eo', 'pipefail', '-c', step?.run ?? ''], {
    cwd: checkout,
    encoding: 'utf8',
    env: { ...process.env, RUNNER_TEMP: folder },
  })
}

/** Every file and link of the checkout, but the link to the scripts. */
const checkoutFiles = () =>
  spawnSync('find', ['.', '!', '-type', 'd'], {
    cwd: checkout,
    encoding: 'utf8',
  })
    .stdout.split('\n')
    .filter((file) => file && file !== './app/apps')
    .sort()

test('the programs one job packs are the ones another takes, ready to run', () => {
  const packed = runStep('Pack the audio programs')
  expect(packed.status, packed.stderr).toBe(0)
  rmSync(bin, { recursive: true })

  const unpacked = runStep('Unpack the audio programs')
  expect(unpacked.status, unpacked.stderr).toBe(0)
  expect(checkoutFiles()).toEqual(
    PROGRAMS.map((program) => `./app/tauri/bin/${program}`).sort(),
  )
  for (const program of PROGRAMS) {
    expect(readFileSync(join(bin, program), 'utf8')).toBe(`built: ${program}`)
    expect(statSync(join(bin, program)).mode & 0o111).toBe(0o111)
  }
})

test('anything but the two programs is refused, and nothing reaches the checkout', () => {
  const [audio, pluginHost] = PROGRAMS
  /** What another job could hand over instead, made in the folder it is packed from. */
  const handovers: Record<string, (from: string) => void> = {
    'a script over one of the checkout’s': (from) => {
      mkdirSync(join(from, 'scripts'))
      writeFileSync(join(from, 'scripts/release.sh'), 'planted')
    },
    'one more program': (from) =>
      writeFileSync(join(from, 'church-hub-audio-planted'), 'planted'),
    'a link in place of a program': (from) => {
      rmSync(join(from, audio))
      symlinkSync('/bin/sh', join(from, audio))
    },
    'a folder in place of a program': (from) => {
      rmSync(join(from, audio))
      mkdirSync(join(from, audio))
    },
    'one program missing': (from) => rmSync(join(from, pluginHost)),
  }
  rmSync(bin, { recursive: true })

  for (const [what, change] of Object.entries(handovers)) {
    const from = join(folder, 'handed-over')
    for (const old of [from, join(folder, 'audio-programs-unpacked')]) {
      rmSync(old, { recursive: true, force: true })
    }
    mkdirSync(from)
    for (const program of PROGRAMS) writeFileSync(join(from, program), 'taken')
    change(from)
    mkdirSync(join(folder, 'audio-programs'), { recursive: true })
    const tar = join(folder, 'audio-programs/audio-programs.tar')
    expect(spawnSync('tar', ['-cf', tar, '-C', from, '.']).status).toBe(0)

    const { status, stderr } = runStep('Unpack the audio programs')
    expect(status, `${what}: ${stderr}`).not.toBe(0)
    expect(stderr, what).toContain('These are not the audio programs')
    expect(checkoutFiles(), what).toEqual([])
  }
})
