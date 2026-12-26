/** RIFF, a JUNK chunk kept for RF64's ds64, fmt, then data: the samples start here (the audio process's too). */
export const WAV_HEADER_BYTES = 80
const MAX_RIFF_DATA = 0xffffffff - WAV_HEADER_BYTES

/** The header of a mono PCM WAV with `dataBytes` of samples; RF64 past 4 GB. */
export function wavHeader(
  sampleRate: number,
  dataBytes: number,
  bitDepth = 24,
): Buffer {
  const sampleBytes = bitDepth / 8
  const h = Buffer.alloc(WAV_HEADER_BYTES)
  const rf64 = dataBytes > MAX_RIFF_DATA
  h.write(rf64 ? 'RF64' : 'RIFF', 0, 'ascii')
  h.writeUInt32LE(rf64 ? 0xffffffff : WAV_HEADER_BYTES - 8 + dataBytes, 4)
  h.write('WAVE', 8, 'ascii')
  h.write(rf64 ? 'ds64' : 'JUNK', 12, 'ascii')
  h.writeUInt32LE(28, 16)
  if (rf64) {
    h.writeBigUInt64LE(BigInt(WAV_HEADER_BYTES - 8 + dataBytes), 20)
    h.writeBigUInt64LE(BigInt(dataBytes), 28)
    h.writeBigUInt64LE(BigInt(dataBytes / sampleBytes), 36)
  }
  h.write('fmt ', 48, 'ascii')
  h.writeUInt32LE(16, 52)
  h.writeUInt16LE(1, 56) // PCM
  h.writeUInt16LE(1, 58) // mono
  h.writeUInt32LE(sampleRate, 60)
  h.writeUInt32LE(sampleRate * sampleBytes, 64)
  h.writeUInt16LE(sampleBytes, 68)
  h.writeUInt16LE(bitDepth, 70)
  h.write('data', 72, 'ascii')
  h.writeUInt32LE(rf64 ? 0xffffffff : dataBytes, 76)
  return h
}
