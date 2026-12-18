import { mkdirSync, rmSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'

import { AudioReader } from './AudioReader'
import type { AudioInfo } from './types'
import { runFfmpeg } from '../../../livestream/stream-engine/ffmpeg/runFfmpeg'

/** Decoding a long multichannel file takes a while: allow hours, not runFfmpeg's seconds. */
const DECODE_TIMEOUT_MS = 6 * 60 * 60_000

let decoded = 0

/**
 * A file decoded by FFmpeg into raw 32-bit float samples in `dir`, at `sampleRate`, played `rate` times as fast
 * (varispeed: pitch too). Reading it, file second x is at x / rate. The raw file goes when the reader closes.
 */
export async function decodeWithFfmpeg(
  file: string,
  info: AudioInfo,
  options: {
    dir: string
    sampleRate: number
    rate: number
    signal?: AbortSignal
  },
): Promise<AudioReader> {
  const { dir, sampleRate, rate, signal } = options
  mkdirSync(dir, { recursive: true })
  const out = join(dir, `${basename(file)}.${process.pid}.${++decoded}.f32`)
  const filters =
    rate === 1
      ? `aresample=${sampleRate}`
      : `asetrate=${Math.round(info.sampleRate * rate)},aresample=${sampleRate}`
  const { code, stderr } = await runFfmpeg(
    [
      '-v',
      'error',
      '-y',
      '-i',
      file,
      '-vn',
      '-af',
      filters,
      '-f',
      'f32le',
      '-c:a',
      'pcm_f32le',
      out,
    ],
    DECODE_TIMEOUT_MS,
    signal,
  )
  if (code !== 0) {
    rmSync(out, { force: true })
    const why = stderr.trim().split('\n').pop() || `FFmpeg exited with ${code}`
    throw new Error(`${basename(file)} could not be decoded: ${why}`)
  }
  const frames = Math.floor(statSync(out).size / (4 * info.channels))
  return new AudioReader(
    out,
    {
      sampleRate,
      channels: info.channels,
      frames,
      bits: 32,
      float: true,
      container: 'other',
      plainPcm: false,
      dataOffset: 0,
      bigEndian: false,
    },
    out,
  )
}
