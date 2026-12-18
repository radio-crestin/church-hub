import { extname } from 'node:path'

import type { AudioInfo } from './types'
import { runFfmpeg } from '../../../livestream/stream-engine/ffmpeg/runFfmpeg'

const NAMED_LAYOUTS: Record<string, number> = {
  mono: 1,
  stereo: 2,
  downmix: 2,
  quad: 4,
  hexagonal: 6,
  octagonal: 8,
  hexadecagonal: 16,
}

/** "stereo" → 2, "5.1(side)" → 6, "16 channels" → 16. */
function channelsOf(layout: string): number | null {
  const counted = /^(\d+) channels/.exec(layout)
  if (counted) return Number(counted[1])
  const dotted = /^(\d+)\.(\d+)/.exec(layout)
  if (dotted) return Number(dotted[1]) + Number(dotted[2])
  return NAMED_LAYOUTS[layout.replace(/\(.*$/, '')] ?? null
}

/** A file WAV/AIFF headers don't describe (FLAC, MP3, …), from FFmpeg's description of its first audio stream. */
export async function probeWithFfmpeg(file: string): Promise<AudioInfo> {
  // FFmpeg describes its input, then stops: no output was asked for.
  const { stderr } = await runFfmpeg(['-i', file], 20_000)
  const stream =
    /Stream #\d+:\d+.*?: Audio: [^,]+, (\d+) Hz, ([^,\n]+)(?:, ([a-z0-9]+))?/.exec(
      stderr,
    )
  if (!stream) {
    const why = stderr.trim().split('\n').pop()
    throw new Error(
      `${extname(file).slice(1).toUpperCase() || 'This file'} can't be read${why ? `: ${why}` : ''}`,
    )
  }
  const sampleRate = Number(stream[1])
  const channels = channelsOf((stream[2] as string).trim())
  if (!channels) throw new Error(`an audio layout not read here (${stream[2]})`)
  const duration = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr)
  const seconds = duration
    ? Number(duration[1]) * 3600 +
      Number(duration[2]) * 60 +
      Number(duration[3])
    : 0
  const bits = /(\d+)/.exec(stream[3] ?? '')
  return {
    sampleRate,
    channels,
    frames: Math.round(seconds * sampleRate),
    bits: bits ? Number(bits[1]) : 24,
    float: false,
    container: 'other',
    plainPcm: false,
  }
}
