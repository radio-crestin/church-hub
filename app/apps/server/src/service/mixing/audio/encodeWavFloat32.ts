/** A mono 32-bit float WAV: an impulse response or an averaged recording, kept at full resolution. */
export function encodeWavFloat32(
  samples: Float32Array,
  sampleRate: number,
): Uint8Array<ArrayBuffer> {
  const data = samples.length * 4
  // fmt with cbSize (18 bytes), as a non-PCM format has it.
  const header = 46
  const buffer = new ArrayBuffer(header + data)
  const view = new DataView(buffer)
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      view.setUint8(offset + i, text.charCodeAt(i))
  }
  ascii(0, 'RIFF')
  view.setUint32(4, header - 8 + data, true)
  ascii(8, 'WAVE')
  ascii(12, 'fmt ')
  view.setUint32(16, 18, true)
  view.setUint16(20, 3, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 4, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 32, true)
  view.setUint16(36, 0, true)
  ascii(38, 'data')
  view.setUint32(42, data, true)
  for (let i = 0; i < samples.length; i++)
    view.setFloat32(header + i * 4, samples[i] ?? 0, true)
  return new Uint8Array(buffer)
}
