import { closeSync, openSync, readSync, rmSync } from 'node:fs'

import type { AudioInfo, SampleLayout } from './types'

type Decode = (buf: Buffer, at: number) => number

function decoderOf({
  bits,
  float,
  bigEndian,
}: AudioInfo & SampleLayout): Decode {
  if (float) {
    if (bits === 64) {
      return bigEndian
        ? (b, a) => b.readDoubleBE(a)
        : (b, a) => b.readDoubleLE(a)
    }
    return bigEndian ? (b, a) => b.readFloatBE(a) : (b, a) => b.readFloatLE(a)
  }
  // WAV 8-bit is unsigned, AIFF's signed.
  if (bits === 8) {
    return bigEndian
      ? (b, a) => b.readInt8(a) / 128
      : (b, a) => ((b[a] as number) - 128) / 128
  }
  const scale = 2 ** (bits - 1)
  const bytes = bits / 8
  return bigEndian
    ? (b, a) => b.readIntBE(a, bytes) / scale
    : (b, a) => b.readIntLE(a, bytes) / scale
}

/**
 * An open audio file read at any frame, as one Float32Array per channel: a WAV or AIFF as it is, or the raw float
 * samples FFmpeg decoded it to (`temp`, removed on close).
 */
export class AudioReader {
  private fd: number
  private bytes: number
  private frameBytes: number
  private decode: Decode

  constructor(
    readonly file: string,
    readonly info: AudioInfo & SampleLayout,
    private temp: string | null = null,
  ) {
    this.fd = openSync(file, 'r')
    this.bytes = info.bits / 8
    this.frameBytes = this.bytes * info.channels
    this.decode = decoderOf(info)
  }

  get channels(): number {
    return this.info.channels
  }

  /** `count` frames from `start`; frames outside the file read as silence. */
  read(start: number, count: number): Float32Array[] {
    const channels = this.info.channels
    const out = Array.from({ length: channels }, () => new Float32Array(count))
    const first = Math.max(0, start)
    const last = Math.min(this.info.frames, start + count)
    if (last <= first) return out
    const buf = Buffer.alloc((last - first) * this.frameBytes)
    readSync(
      this.fd,
      buf,
      0,
      buf.length,
      this.info.dataOffset + first * this.frameBytes,
    )
    for (let f = 0; f < last - first; f++) {
      const at = f * this.frameBytes
      for (let c = 0; c < channels; c++) {
        ;(out[c] as Float32Array)[first - start + f] = this.decode(
          buf,
          at + c * this.bytes,
        )
      }
    }
    return out
  }

  close(): void {
    closeSync(this.fd)
    if (this.temp) rmSync(this.temp, { force: true })
  }
}
