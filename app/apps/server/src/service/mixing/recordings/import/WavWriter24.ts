import { closeSync, openSync, writeSync } from 'node:fs'

/** RIFF, a JUNK chunk kept for RF64's ds64, fmt, then data: the samples start here. */
const HEADER_BYTES = 80
const MAX_RIFF_DATA = 0xffffffff - HEADER_BYTES

function header(sampleRate: number, dataBytes: number): Buffer {
  const h = Buffer.alloc(HEADER_BYTES)
  const rf64 = dataBytes > MAX_RIFF_DATA
  h.write(rf64 ? 'RF64' : 'RIFF', 0, 'ascii')
  h.writeUInt32LE(rf64 ? 0xffffffff : HEADER_BYTES - 8 + dataBytes, 4)
  h.write('WAVE', 8, 'ascii')
  h.write(rf64 ? 'ds64' : 'JUNK', 12, 'ascii')
  h.writeUInt32LE(28, 16)
  if (rf64) {
    h.writeBigUInt64LE(BigInt(HEADER_BYTES - 8 + dataBytes), 20)
    h.writeBigUInt64LE(BigInt(dataBytes), 28)
    h.writeBigUInt64LE(BigInt(dataBytes / 3), 36)
  }
  h.write('fmt ', 48, 'ascii')
  h.writeUInt32LE(16, 52)
  h.writeUInt16LE(1, 56) // PCM
  h.writeUInt16LE(1, 58) // mono
  h.writeUInt32LE(sampleRate, 60)
  h.writeUInt32LE(sampleRate * 3, 64)
  h.writeUInt16LE(3, 68)
  h.writeUInt16LE(24, 70)
  h.write('data', 72, 'ascii')
  h.writeUInt32LE(rf64 ? 0xffffffff : dataBytes, 76)
  return h
}

/** A mono 24-bit PCM WAV written a block at a time, as recordings are (RF64 past 4 GB). */
export class WavWriter24 {
  private fd: number
  private dataBytes = 0

  constructor(
    readonly file: string,
    readonly sampleRate: number,
  ) {
    this.fd = openSync(file, 'w')
    writeSync(this.fd, header(sampleRate, 0))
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
      header(this.sampleRate, this.dataBytes),
      0,
      HEADER_BYTES,
      0,
    )
    closeSync(this.fd)
  }
}
