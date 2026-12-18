import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
} from 'node:fs'
import { join } from 'node:path'

import { pruneFileCache } from './pruneFileCache'
import { runFfmpeg } from '../../../livestream/stream-engine/ffmpeg/runFfmpeg'
import { MixingInputError } from '../../console/mixingErrors'
import { recordingsDir } from '../recordingPaths'

/**
 * Any audio file (WAV, MP3, AIFF, FLAC…) as a mono 24-bit WAV at `sampleRate` the audio process can play, converted
 * by FFmpeg once and kept by the file's path, size and time; the cache keeps the files used last.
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
  if (existsSync(target)) {
    const now = new Date()
    utimesSync(target, now, now)
    return target
  }
  mkdirSync(dir, { recursive: true })
  // Written aside and renamed when complete: a conversion cut short never leaves a file the cache takes as done.
  const part = join(dir, `${key}.part.wav`)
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
      part,
    ],
    120_000,
  )
  if (run.code !== 0) {
    rmSync(part, { force: true })
    throw new MixingInputError(
      `Could not read ${file} as audio: ${run.stderr.trim().split('\n').at(-1) ?? 'FFmpeg failed'}`,
    )
  }
  renameSync(part, target)
  pruneFileCache(dir, target)
  return target
}
