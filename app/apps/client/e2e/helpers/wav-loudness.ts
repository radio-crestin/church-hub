import { readFileSync } from 'node:fs'

const HEADER_BYTES = 44
const CHANNELS = 2

/**
 * How loud a WAV file the server made (16-bit stereo) is between two of its
 * seconds, in dB: 0 is as loud as it can be, and 6 less is half of it.
 */
export function loudnessOf(path: string) {
  const file = readFileSync(path)
  const rate = file.readUInt32LE(24)
  const sampleAt = (index: number) =>
    file.readInt16LE(HEADER_BYTES + index * 2) / 32768
  return (from: number, to: number): number => {
    const start = Math.round(from * rate) * CHANNELS
    const end = Math.round(to * rate) * CHANNELS
    let sum = 0
    for (let i = start; i < end; i++) sum += sampleAt(i) ** 2
    return 10 * Math.log10(sum / (end - start) + 1e-12)
  }
}
