import type { WavInfo } from './types'

/** Reads one sample (-1..1) of 8, 16, 24 or 32-bit PCM, or 32 or 64-bit float. */
export function sampleDecoder(
  info: Pick<WavInfo, 'bitDepth' | 'float'>,
): (buf: Buffer, at: number) => number {
  if (info.float) {
    if (info.bitDepth === 32) return (b, at) => b.readFloatLE(at)
    if (info.bitDepth === 64) return (b, at) => b.readDoubleLE(at)
  } else {
    switch (info.bitDepth) {
      case 8:
        return (b, at) => ((b[at] as number) - 128) / 128
      case 16:
        return (b, at) => b.readInt16LE(at) / 0x8000
      case 24:
        // Bit by bit: ten times faster than readIntLE, which a whole track's waveform reads at every sample.
        return (b, at) =>
          ((((b[at] as number) |
            ((b[at + 1] as number) << 8) |
            ((b[at + 2] as number) << 16)) <<
            8) >>
            8) /
          0x800000
      case 32:
        return (b, at) => b.readInt32LE(at) / 0x80000000
    }
  }
  throw new Error(
    `${info.bitDepth}-bit ${info.float ? 'float' : 'PCM'} WAV is not supported`,
  )
}
