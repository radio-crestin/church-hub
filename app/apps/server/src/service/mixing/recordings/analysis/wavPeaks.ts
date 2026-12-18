import { closeSync, openSync, readSync } from 'node:fs'

import { readWavInfo } from './readWavInfo'
import { sampleDecoder } from './sampleDecoder'

const CHUNK_FRAMES = 65536

/** The loudest sample (0..1) in each of `bins` equal slices of a WAV's first channel, read in chunks: its waveform. */
export function wavPeaks(file: string, bins: number): number[] {
  const info = readWavInfo(file)
  if (!info || info.dataBytes === 0) return []
  const decode = sampleDecoder(info)
  const frame = (info.bitDepth / 8) * info.channels
  const frames = Math.floor(info.dataBytes / frame)
  const perBin = Math.max(1, Math.ceil(frames / bins))
  const peaks = new Array<number>(
    Math.min(bins, Math.ceil(frames / perBin)),
  ).fill(0)
  // Long files: one sample in each stretch of `stride` rather than all of them, at a varying place in it, so a
  // steady tone isn't always caught at the same phase (its zero crossing).
  const stride = Math.max(1, Math.floor(perBin / 2000))
  const buf = Buffer.alloc(CHUNK_FRAMES * frame)
  const fd = openSync(file, 'r')
  try {
    for (let start = 0; start < frames; start += CHUNK_FRAMES) {
      const count = Math.min(CHUNK_FRAMES, frames - start)
      readSync(fd, buf, 0, count * frame, info.dataOffset + start * frame)
      for (let at = 0; at < count; at += stride) {
        const jitter = (Math.imul(start + at, 2654435761) >>> 0) / 2 ** 32
        const i = Math.min(count - 1, at + Math.floor(jitter * stride))
        const value = Math.abs(decode(buf, i * frame))
        const bin = Math.floor((start + i) / perBin)
        if (value > (peaks[bin] as number)) peaks[bin] = value
      }
    }
  } finally {
    closeSync(fd)
  }
  return peaks.map((p) => Math.round(Math.min(1, p) * 1000) / 1000)
}
