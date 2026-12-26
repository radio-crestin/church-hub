import { closeSync, openSync, writeSync } from 'node:fs'

import { WAV_HEADER_BYTES, wavHeader } from './wavHeader'

/** A mono 24-bit PCM WAV written a block at a time, as recordings are (RF64 past 4 GB). */
export class WavWriter24 {
  private fd: number
  private dataBytes = 0

  constructor(
    readonly file: string,
    readonly sampleRate: number,
  ) {
    this.fd = openSync(file, 'w')
    writeSync(this.fd, wavHeader(sampleRate, 0))
  }

  /** Appends samples in -1..1 (beyond that, clipped). */
  write(samples: Float32Array): void {
    const buf = Buffer.alloc(samples.length * 3)
    for (let i = 0, at = 0; i < samples.length; i++, at += 3) {
      const s = Math.max(-1, Math.min(1, samples[i] as number))
      const v = Math.round(s * 0x7fffff)
      buf[at] = v & 0xff
      buf[at + 1] = (v >> 8) & 0xff
      buf[at + 2] = (v >> 16) & 0xff
    }
    writeSync(this.fd, buf)
    this.dataBytes += buf.length
  }

  close(): void {
    writeSync(
      this.fd,
      wavHeader(this.sampleRate, this.dataBytes),
      0,
      WAV_HEADER_BYTES,
      0,
    )
    closeSync(this.fd)
  }
}
