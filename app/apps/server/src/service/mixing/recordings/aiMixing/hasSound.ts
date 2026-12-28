import { closeSync, openSync, readSync } from 'node:fs'

import { SILENT_DBFS } from '../analysis/analysisConstants'
import type { WavInfo } from '../analysis/types'

const BLOCK_BYTES = 1024 * 1024
/** Read first, evenly over the whole take: nearly every track with sound has some there, so few are read whole. */
const PROBES = 64
const PROBE_BYTES = 48 * 1024

/** Whether any sample in the block is louder than SILENT_DBFS: read from its top 16 bits, enough down to -90 dBFS. */
function isHeard(block: Buffer, sampleBytes: number, loud: number): boolean {
  for (let at = sampleBytes - 2; at + 1 < block.length; at += sampleBytes) {
    const value =
      (((block[at] as number) | ((block[at + 1] as number) << 8)) << 16) >> 16
    if (value > loud || value < -loud) return true
  }
  return false
}

/**
 * Whether a track has sound: some sample louder than silence (SILENT_DBFS). It stops at the first one; only a silent
 * track is read to its end.
 */
export function hasSound(
  path: string,
  { bitDepth, dataOffset, dataBytes }: WavInfo,
): boolean {
  const sampleBytes = bitDepth / 8
  const loud = 0x8000 * 10 ** (SILENT_DBFS / 20)
  const block = Buffer.allocUnsafe(BLOCK_BYTES - (BLOCK_BYTES % sampleBytes))
  const fd = openSync(path, 'r')
  const heardAt = (from: number, length: number) => {
    const at = from - (from % sampleBytes)
    const read = readSync(
      fd,
      block,
      0,
      Math.min(length, block.length, dataBytes - at),
      dataOffset + at,
    )
    return isHeard(block.subarray(0, read), sampleBytes, loud)
  }
  try {
    const apart = dataBytes / PROBES
    if (apart > PROBE_BYTES) {
      for (let i = 0; i < PROBES; i++) {
        if (heardAt(Math.floor(i * apart), PROBE_BYTES)) return true
      }
    }
    for (let at = 0; at < dataBytes; at += block.length) {
      if (heardAt(at, block.length)) return true
    }
    return false
  } finally {
    closeSync(fd)
  }
}
