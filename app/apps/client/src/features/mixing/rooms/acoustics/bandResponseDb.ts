import type { PeqBand } from './types'

const SAMPLE_RATE = 48000

/**
 * One EQ band's gain in dB at a frequency: the RBJ cookbook biquad (bell or
 * shelf) a digital console runs, evaluated on the unit circle.
 */
export function bandResponseDb(band: PeqBand, freqHz: number): number {
  const A = 10 ** (band.gainDb / 40)
  const w0 = (2 * Math.PI * band.freqHz) / SAMPLE_RATE
  const cos = Math.cos(w0)
  const alpha = Math.sin(w0) / (2 * band.q)
  const root = 2 * Math.sqrt(A) * alpha
  const [b0, b1, b2, a0, a1, a2] =
    band.type === 'PEQ'
      ? [
          1 + alpha * A,
          -2 * cos,
          1 - alpha * A,
          1 + alpha / A,
          -2 * cos,
          1 - alpha / A,
        ]
      : band.type === 'LShv'
        ? [
            A * (A + 1 - (A - 1) * cos + root),
            2 * A * (A - 1 - (A + 1) * cos),
            A * (A + 1 - (A - 1) * cos - root),
            A + 1 + (A - 1) * cos + root,
            -2 * (A - 1 + (A + 1) * cos),
            A + 1 + (A - 1) * cos - root,
          ]
        : [
            A * (A + 1 + (A - 1) * cos + root),
            -2 * A * (A - 1 + (A + 1) * cos),
            A * (A + 1 + (A - 1) * cos - root),
            A + 1 - (A - 1) * cos + root,
            2 * (A - 1 - (A + 1) * cos),
            A + 1 - (A - 1) * cos - root,
          ]
  const w = (2 * Math.PI * freqHz) / SAMPLE_RATE
  const magnitude = (c0: number, c1: number, c2: number) => {
    const re = c0 + c1 * Math.cos(w) + c2 * Math.cos(2 * w)
    const im = -c1 * Math.sin(w) - c2 * Math.sin(2 * w)
    return re * re + im * im
  }
  return 10 * Math.log10(magnitude(b0, b1, b2) / magnitude(a0, a1, a2))
}
