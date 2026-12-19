import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * A known-problem multitrack for the mix analysis (CH-313), as 24-bit mono
 * 48 kHz WAVs a recording import takes (`<prefix> - NN Name.wav`):
 * - 01 Vocal: pink noise in phrases (-14 to -30 dBFS, a whisper, room tone) with
 *   a 320 Hz build-up (+9 dB, Q 1.4) and a ringing 2.5 kHz resonance
 *   (+18 dB, Q 40): what the analysis must find.
 * - 02 Vocal post: the same after a strip's processing: 2:1 compression over
 *   -40 dBFS, a gate closing under -42 dBFS, 6 dB down, 320 Hz cut 6 dB.
 * - 03 Vocal mic 2: the vocal 2 ms later, polarity inverted, 3 dB down.
 * - 04 Keys: other noise in the same range, as loud: it masks the vocal.
 */

const RATE = 48_000
const CYCLE: { seconds: number; db: number }[] = [
  { seconds: 0.5, db: -14 },
  { seconds: 0.5, db: -18 },
  { seconds: 0.5, db: -22 },
  { seconds: 0.5, db: -26 },
  { seconds: 0.5, db: -30 },
  { seconds: 0.5, db: -45 },
  { seconds: 0.5, db: -70 },
]
const DELAY_SAMPLES = 96

/** Deterministic white noise (mulberry32), -1..1. */
function noise(seed: number, n: number): Float64Array {
  let state = seed >>> 0
  const out = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    out[i] = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
  }
  return out
}

/** Paul Kellet's pink filter, normalised to an RMS of 1. */
function pink(white: Float64Array): Float64Array {
  const out = new Float64Array(white.length)
  let [b0, b1, b2, b3, b4, b5, b6] = [0, 0, 0, 0, 0, 0, 0]
  for (let i = 0; i < white.length; i++) {
    const w = white[i] ?? 0
    b0 = 0.99886 * b0 + w * 0.0555179
    b1 = 0.99332 * b1 + w * 0.0750759
    b2 = 0.969 * b2 + w * 0.153852
    b3 = 0.8665 * b3 + w * 0.3104856
    b4 = 0.55 * b4 + w * 0.5329522
    b5 = -0.7616 * b5 - w * 0.016898
    out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362
    b6 = w * 0.115926
  }
  return normalise(out)
}

function normalise(x: Float64Array): Float64Array {
  let sum = 0
  for (const v of x) sum += v * v
  const rms = Math.sqrt(sum / x.length)
  return x.map((v) => v / rms)
}

/** An RBJ peaking EQ at `hz`, `db`, `q`. */
function peaking(
  x: Float64Array,
  hz: number,
  db: number,
  q: number,
): Float64Array {
  const a = 10 ** (db / 40)
  const w = (2 * Math.PI * hz) / RATE
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha / a
  const b = [
    (1 + alpha * a) / a0,
    (-2 * Math.cos(w)) / a0,
    (1 - alpha * a) / a0,
  ]
  const c = [(-2 * Math.cos(w)) / a0, (1 - alpha / a) / a0]
  const out = new Float64Array(x.length)
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i] ?? 0
    const y0 =
      (b[0] ?? 0) * x0 +
      (b[1] ?? 0) * x1 +
      (b[2] ?? 0) * x2 -
      (c[0] ?? 0) * y1 -
      (c[1] ?? 0) * y2
    out[i] = y0
    x2 = x1
    x1 = x0
    y2 = y1
    y1 = y0
  }
  return out
}

/** Each sample's phrase level in dBFS (RMS), cycling through CYCLE. */
function phraseLevels(n: number): Float64Array {
  const levels = new Float64Array(n)
  let i = 0
  while (i < n) {
    for (const phrase of CYCLE) {
      const end = Math.min(n, i + Math.round(phrase.seconds * RATE))
      levels.fill(phrase.db, i, end)
      i = end
    }
  }
  return levels
}

/** A strip's compressor (2:1 over -40) and gate (closed under -42), on the phrase levels: the gain in dB, or null when gated. */
function stripGainDb(db: number): number | null {
  if (db < -42) return null
  return db > -40 ? -(db + 40) / 2 : 0
}

function wav24(file: string, samples: Float64Array): void {
  const data = Buffer.alloc(samples.length * 3)
  samples.forEach((v, i) => {
    const s = Math.max(-8388608, Math.min(8388607, Math.round(v * 8388607)))
    data.writeIntLE(s, i * 3, 3)
  })
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(RATE, 24)
  header.writeUInt32LE(RATE * 3, 28)
  header.writeUInt16LE(3, 32)
  header.writeUInt16LE(24, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  writeFileSync(file, Buffer.concat([header, data]))
}

export const PROBLEM_MIX = {
  ringingHz: 2500,
  buildupHz: 315,
  delayMs: (DELAY_SAMPLES / RATE) * 1000,
  ratio: 2,
  tracks: ['Vocal', 'Vocal post', 'Vocal mic 2', 'Keys'],
}

/** Writes the four stems into `folder` as `<prefix> - NN Name.wav`, `seconds` long. */
export function writeProblemMix(
  folder: string,
  prefix: string,
  seconds = 12,
): string[] {
  const n = seconds * RATE
  const levels = phraseLevels(n)
  const shaped = normalise(
    peaking(peaking(pink(noise(1, n)), 320, 9, 1.4), 2500, 18, 40),
  )
  const vocal = shaped.map((v, i) => v * 10 ** ((levels[i] ?? 0) / 20))
  const cut = normalise(peaking(shaped, 320, -6, 1.4))
  const post = cut.map((v, i) => {
    const db = levels[i] ?? 0
    const gain = stripGainDb(db)
    return gain === null ? 0 : v * 10 ** ((db + gain - 6) / 20)
  })
  const mic2 = vocal.map(
    (_, i) => -(vocal[i - DELAY_SAMPLES] ?? 0) * 10 ** (-3 / 20),
  )
  const keys = pink(noise(2, n)).map(
    (v, i) => v * 10 ** ((levels[i] ?? 0) / 20),
  )
  const files = [vocal, post, mic2, keys].map((samples, k) => {
    const file = join(
      folder,
      `${prefix} - ${String(k + 1).padStart(2, '0')} ${PROBLEM_MIX.tracks[k]}.wav`,
    )
    wav24(file, samples)
    return file
  })
  return files
}
