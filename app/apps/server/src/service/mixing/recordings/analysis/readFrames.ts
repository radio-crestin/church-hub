import { readSync } from 'node:fs'

import { frameRange } from './frameRange'
import { sampleDecoder } from './sampleDecoder'
import type { WavInfo } from './types'

/** `count` samples of the first channel from `atMs`, from the open file (fewer at its end). */
export function readFrames(
  fd: number,
  info: WavInfo,
  atMs: number,
  count: number,
): Float32Array {
  const frame = (info.bitDepth / 8) * info.channels
  const { first, count: available } = frameRange(info, atMs)
  const n = Math.min(count, available)
  const buf = Buffer.alloc(n * frame)
  readSync(fd, buf, 0, buf.length, info.dataOffset + first * frame)
  const decode = sampleDecoder(info)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = decode(buf, i * frame)
  return out
}
