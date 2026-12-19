import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { pruneFileCache } from '../../recordings/playback/pruneFileCache'
import { recordingsDir } from '../../recordings/recordingPaths'
import { encodeWav16 } from '../testSignal/encodeWav16'
import { generateSignal } from '../testSignal/generateSignal'
import type { SignalSpec } from '../testSignal/signalKinds'

/**
 * The signal as a mono WAV the audio process plays, made once per spec (the signals are seeded, so a spec is always
 * the same sound) among the player's converted files, which keep only the ones used last.
 */
export function signalFile(spec: SignalSpec, sampleRate: number): string {
  const key = createHash('sha1')
    .update(JSON.stringify({ ...spec, sampleRate }))
    .digest('hex')
    .slice(0, 16)
  const dir = join(recordingsDir(), '.files')
  const target = join(dir, `signal-${key}.wav`)
  if (existsSync(target)) return target
  mkdirSync(dir, { recursive: true })
  const part = join(dir, `signal-${key}.part.wav`)
  writeFileSync(
    part,
    encodeWav16(generateSignal({ ...spec, sampleRate }), sampleRate),
  )
  renameSync(part, target)
  pruneFileCache(dir, target)
  return target
}
