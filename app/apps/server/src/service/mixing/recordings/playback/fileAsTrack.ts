import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { runFfmpeg } from '../../../livestream/stream-engine/ffmpeg/runFfmpeg'
import { MixingInputError } from '../../console/mixingErrors'
import { recordingsDir } from '../recordingPaths'

/**
 * Any audio file (WAV, MP3, AIFF, FLAC…) as a mono 24-bit WAV at `sampleRate` the audio process can play, converted
 * by FFmpeg once and kept by the file's path, size and time.
 */
export async function fileAsTrack(
  file: string,
  sampleRate: number,
): Promise<string> {
  if (!existsSync(file)) throw new MixingInputError(`No file ${file}`)
  const stat = statSync(file)
  const key = createHash('sha1')
    .update(`${file}\n${stat.size}\n${stat.mtimeMs}\n${sampleRate}`)
    .digest('hex')
    .slice(0, 16)
  const dir = join(recordingsDir(), '.files')
  const target = join(dir, `${key}.wav`)
  if (existsSync(target)) return target
  mkdirSync(dir, { recursive: true })
  const run = await runFfmpeg(
    [
      '-y',
      '-i',
      file,
      '-vn',
      '-ac',
      '1',
      '-ar',
      String(sampleRate),
      '-c:a',
      'pcm_s24le',
      '-map_metadata',
      '-1',
      target,
    ],
    120_000,
  )
  if (run.code !== 0) {
    throw new MixingInputError(
      `Could not read ${file} as audio: ${run.stderr.trim().split('\n').at(-1) ?? 'FFmpeg failed'}`,
    )
  }
  return target
}
