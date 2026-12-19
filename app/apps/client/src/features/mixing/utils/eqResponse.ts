/** One EQ band as the console has it (X32 / X Air: eq/N/type, f, g, q). */
export interface EqBand {
  type: string
  f: number
  g: number
  q: number
}

const SAMPLE_RATE = 48000

type Coefficients = [number, number, number, number, number, number]

/** RBJ cookbook biquads: the same shapes the console's bands draw. */
function biquad(kind: string, f: number, g: number, q: number): Coefficients {
  const w0 = (2 * Math.PI * Math.min(f, SAMPLE_RATE / 2.1)) / SAMPLE_RATE
  const cos = Math.cos(w0)
  const A = 10 ** (g / 40)
  const alpha = Math.sin(w0) / (2 * q)
  const root = 2 * Math.sqrt(A) * alpha
  switch (kind) {
    case 'lowshelf':
      return [
        A * (A + 1 - (A - 1) * cos + root),
        2 * A * (A - 1 - (A + 1) * cos),
        A * (A + 1 - (A - 1) * cos - root),
        A + 1 + (A - 1) * cos + root,
        -2 * (A - 1 + (A + 1) * cos),
        A + 1 + (A - 1) * cos - root,
      ]
    case 'highshelf':
      return [
        A * (A + 1 + (A - 1) * cos + root),
        -2 * A * (A - 1 + (A + 1) * cos),
        A * (A + 1 + (A - 1) * cos - root),
        A + 1 - (A - 1) * cos + root,
        2 * (A - 1 - (A + 1) * cos),
        A + 1 - (A - 1) * cos - root,
      ]
    case 'highpass':
      return [
        (1 + cos) / 2,
        -(1 + cos),
        (1 + cos) / 2,
        1 + alpha,
        -2 * cos,
        1 - alpha,
      ]
    case 'lowpass':
      return [
        (1 - cos) / 2,
        1 - cos,
        (1 - cos) / 2,
        1 + alpha,
        -2 * cos,
        1 - alpha,
      ]
    default:
      return [
        1 + alpha * A,
        -2 * cos,
        1 - alpha * A,
        1 + alpha / A,
        -2 * cos,
        1 - alpha / A,
      ]
  }
}

function magnitudeDb(
  [b0, b1, b2, a0, a1, a2]: Coefficients,
  freq: number,
): number {
  const w = (2 * Math.PI * freq) / SAMPLE_RATE
  const c1 = Math.cos(w)
  const s1 = Math.sin(w)
  const c2 = Math.cos(2 * w)
  const s2 = Math.sin(2 * w)
  const numRe = b0 + b1 * c1 + b2 * c2
  const numIm = -(b1 * s1 + b2 * s2)
  const denRe = a0 + a1 * c1 + a2 * c2
  const denIm = -(a1 * s1 + a2 * s2)
  const power = (numRe ** 2 + numIm ** 2) / (denRe ** 2 + denIm ** 2)
  return 10 * Math.log10(Math.max(power, 1e-12))
}

/** Crossover types on buses (BU6 … LR24): their slope in 6 dB steps. */
function crossoverOrder(type: string): number | null {
  const match = /^(?:BU|BS|LR)(\d+)$/.exec(type)
  return match ? Number(match[1]) / 6 : null
}

/** Whether a band type has a gain (cuts and crossovers don't). */
export function bandHasGain(type: string): boolean {
  return type !== 'LCut' && type !== 'HCut' && crossoverOrder(type) === null
}

/** Whether a band type has a width (shelves and cuts draw at a fixed one). */
export function bandHasQ(type: string): boolean {
  return type === 'PEQ' || type === 'VEQ'
}

/**
 * One band's gain in dB at `freq`. Crossover bands are a high-pass on the low
 * half of the bands and a low-pass on the high half (`isLow`).
 */
export function bandGainDb(band: EqBand, freq: number, isLow: boolean): number {
  const order = crossoverOrder(band.type)
  if (order !== null) {
    const pass = magnitudeDb(
      biquad(isLow ? 'highpass' : 'lowpass', band.f, 0, Math.SQRT1_2),
      freq,
    )
    return (pass * order) / 2
  }
  switch (band.type) {
    case 'LCut':
      return magnitudeDb(biquad('highpass', band.f, 0, Math.SQRT1_2), freq)
    case 'HCut':
      return magnitudeDb(biquad('lowpass', band.f, 0, Math.SQRT1_2), freq)
    case 'LShv':
      return magnitudeDb(biquad('lowshelf', band.f, band.g, Math.SQRT1_2), freq)
    case 'HShv':
      return magnitudeDb(
        biquad('highshelf', band.f, band.g, Math.SQRT1_2),
        freq,
      )
    default:
      return magnitudeDb(biquad('peak', band.f, band.g, band.q), freq)
  }
}

/** Frequencies from 20 Hz to 20 kHz, evenly spaced per octave. */
export function logFrequencies(count: number, min = 20, max = 20000): number[] {
  const span = Math.log(max / min)
  return Array.from(
    { length: count },
    (_, i) => min * Math.exp((span * i) / (count - 1)),
  )
}

/** The whole EQ's gain in dB at each frequency: the bands' gains added. */
export function eqResponse(bands: EqBand[], freqs: number[]): number[] {
  const half = bands.length / 2
  return freqs.map((freq) =>
    bands.reduce(
      (sum, band, index) => sum + bandGainDb(band, freq, index < half),
      0,
    ),
  )
}
