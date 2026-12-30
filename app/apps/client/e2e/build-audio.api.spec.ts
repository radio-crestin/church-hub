import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { hostTargetTriple } from '../../server/src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'
import { audioProcessFile } from '../../server/src/service/mixing/audio/audioProcessFile'
import { pluginHostFile } from '../../server/src/service/mixing/audio/pluginHostFile'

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
