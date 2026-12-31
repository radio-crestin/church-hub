import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { hostTargetTriple } from '../../server/src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'
import { audioProcessFile } from '../../server/src/service/mixing/audio/audioProcessFile'
import { pluginHostFile } from '../../server/src/service/mixing/audio/pluginHostFile'
import { REPO_ROOT } from '../scripts/test-run/repoPaths'

/**
 * Every test run asks for the audio process to be built. When nothing changed
 * it leaves the programs alone: together they are hundreds of MB, and written
 * again at each start they kept the disk of a test machine busy.
 */

const SERVER = join(import.meta.dirname, '../../server')
const PROGRAMS = [audioProcessFile, pluginHostFile].map((file) =>
  join(SERVER, '../../tauri/bin', file(hostTargetTriple())),
)

const buildAudio = () => {
  const run = spawnSync('bun', ['scripts/build-audio.ts', '--if-cargo'], {
    cwd: SERVER,
    encoding: 'utf8',
  })
  expect(run.status, run.stderr).toBe(0)
}

test('building the audio process again, with nothing changed, writes neither program again', () => {
  test.skip(
    spawnSync('cargo', ['--version']).status !== 0,
    'no Rust on this machine: the audio process is not built',
  )
  test.skip(
    process.env.CHURCH_HUB_AUDIO_PREBUILT === 'true',
    'another job built the programs: this one never builds them',
  )
  buildAudio()
  // A copy written again is a new file: another inode, another change time.
  const files = () =>
    PROGRAMS.map((program) => {
      const { ino, ctimeMs } = statSync(program)
      return { program, ino, ctimeMs }
    })
  const before = files()
  buildAudio()
  expect(files()).toEqual(before)
})

/**
 * Compiling the audio process takes a minute, and most tasks need no sound:
 * the install superfactory.yaml gives a task leaves it for later. Everyone
 * else's install, and every test run, still builds it.
 */
test.describe('who compiles the audio process', () => {
  test.skip(
    process.platform === 'win32',
    'the stand-in for cargo is a shell script',
  )

  let folder: string
  test.beforeEach(() => {
    folder = makeTempDir('church-hub-build-audio-')
    writeFileSync(
      join(folder, 'cargo'),
      `#!/bin/sh\necho "$@" >> "${folder}/calls"\n`,
      { mode: 0o755 },
    )
  })
  test.afterEach(() => removeTempDir(folder))

  /** Whether the command has cargo compile: a stand-in notes it and makes nothing. */
  function compiles(command: string, settings: Record<string, string> = {}) {
    const run = spawnSync('bash', ['-c', command], {
      cwd: join(REPO_ROOT, 'app'),
      encoding: 'utf8',
      env: {
        ...process.env,
        CHURCH_HUB_AUDIO_PREBUILT: '',
        CHURCH_HUB_AUDIO_LATER: '',
        // Nothing is built there, so nothing is copied over this checkout's programs.
        CARGO_TARGET_DIR: folder,
        PATH: `${folder}${delimiter}${process.env.PATH}`,
        ...settings,
      },
    })
    const calls = join(folder, 'calls')
    return {
      compiled:
        existsSync(calls) && /^build /m.test(readFileSync(calls, 'utf8')),
      output: run.stdout + run.stderr,
    }
  }

  /** What `bun install` runs for it, and the settings a task's install gives that. */
  const { postinstall } = JSON.parse(
    readFileSync(join(REPO_ROOT, 'app/package.json'), 'utf8'),
  ).scripts as { postinstall: string }
  const atInstall =
    postinstall.split('&&').find((step) => step.includes('build-audio')) ?? ''
  const [, taskSettings = ''] =
    readFileSync(join(REPO_ROOT, 'superfactory.yaml'), 'utf8').match(
      /^install: cd app && ((?:\w+=\S+ )*)bun install/m,
    ) ?? []

  test('a task’s install leaves it for later, and says how to build it', () => {
    const { compiled, output } = compiles(
      atInstall,
      Object.fromEntries(
        taskSettings
          .trim()
          .split(' ')
          .map((setting) => setting.split('=')),
      ),
    )
    expect(compiled, output).toBe(false)
    expect(output).toContain('bun run build:audio')
  })

  test('a person’s install and a test run compile it', () => {
    const { compiled, output } = compiles(atInstall)
    expect(compiled, output).toBe(true)
  })

  test('building it by name compiles it, whatever the install was told', () => {
    const { compiled, output } = compiles(
      'cd apps/server && bun run build:audio',
      { CHURCH_HUB_AUDIO_LATER: 'true' },
    )
    expect(compiled, output).toBe(true)
  })
})
