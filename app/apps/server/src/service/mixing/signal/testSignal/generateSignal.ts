import { SIGNAL_DEFAULTS, type SignalSpec, VOICE_LEVEL } from './signalKinds'

const FADE_SECONDS = 0.02

/** The signal as mono samples in -1..1, faded in and out so it starts and stops without a click. */
export function generateSignal(spec: SignalSpec): Float32Array {
  const { seconds, hz, fromHz, toHz, peakDbfs, sampleRate } = {
    ...SIGNAL_DEFAULTS,
    ...definedOnly(spec),
  }
  const n = Math.max(1, Math.round(seconds * sampleRate))
  const samples =
    spec.kind === 'pink-noise'
      ? pinkNoise(n)
      : spec.kind === 'sweep'
        ? logSweep(n, sampleRate, fromHz, Math.min(toHz, sampleRate / 2 - 1))
        : spec.kind === 'tone'
          ? tone(n, sampleRate, hz)
          : voice(n, sampleRate)
  // The voice is levelled to a loudness, not a peak; an explicit peak still wins.
  if (spec.kind === 'voice' && spec.peakDbfs === undefined)
    levelTo(samples, VOICE_LEVEL)
  else normalize(samples, 10 ** (peakDbfs / 20))
  fade(samples, Math.round(FADE_SECONDS * sampleRate))
  return samples
}

export function definedOnly<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined),
  ) as Partial<T>
}

/** Seeded, so a signal is the same every time it is made. */
function random(seed = 0x2545f491): () => number {
  let x = seed
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return ((x >>> 0) / 0xffffffff) * 2 - 1
  }
}

/** Paul Kellet's filter on white noise: -3 dB per octave within ±0.05 dB over the audio band. */
function pinkNoise(n: number): Float32Array {
  const white = random()
  const out = new Float32Array(n)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0
  let b4 = 0
  let b5 = 0
  let b6 = 0
  for (let i = 0; i < n; i++) {
    const w = white()
    b0 = 0.99886 * b0 + w * 0.0555179
    b1 = 0.99332 * b1 + w * 0.0750759
    b2 = 0.969 * b2 + w * 0.153852
    b3 = 0.8665 * b3 + w * 0.3104856
    b4 = 0.55 * b4 + w * 0.5329522
    b5 = -0.7616 * b5 - w * 0.016898
    out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362
    b6 = w * 0.115926
  }
  return out
}

/** An exponential sweep: equal time per octave, so the low end gets as much energy as the top. */
function logSweep(
  n: number,
  sampleRate: number,
  fromHz: number,
  toHz: number,
): Float32Array {
  const out = new Float32Array(n)
  const seconds = n / sampleRate
  const rate = Math.log(toHz / fromHz)
  const k = (2 * Math.PI * fromHz * seconds) / rate
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate
    out[i] = Math.sin(k * (Math.exp((t / seconds) * rate) - 1))
  }
  return out
}

function tone(n: number, sampleRate: number, hz: number): Float32Array {
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++)
    out[i] = Math.sin((2 * Math.PI * hz * i) / sampleRate)
  return out
}

/** Vowel formants (Hz) of an adult voice: a, e, i, o, u. */
const VOWELS = [
  [730, 1090, 2440],
  [530, 1840, 2480],
  [270, 2290, 3010],
  [570, 840, 2410],
  [300, 870, 2240],
]

/**
 * A voice-like signal: a glottal pulse train with a gliding pitch (110–180 Hz)
 * through three formant resonators, vowel to vowel with short pauses, so a
 * vocal mic hears what it is built for.
 */
function voice(n: number, sampleRate: number): Float32Array {
  const out = new Float32Array(n)
  const noise = random(0x1234567)
  const syllable = Math.round(0.45 * sampleRate)
  const gap = Math.round(0.12 * sampleRate)
  const states = [0, 1, 2].map(() => ({ y1: 0, y2: 0 }))
  let phase = 0
  for (let i = 0; i < n; i++) {
    const inSyllable = i % (syllable + gap)
    if (inSyllable >= syllable) {
      out[i] = 0
      continue
    }
    const vowel = VOWELS[Math.floor(i / (syllable + gap)) % VOWELS.length] ?? []
    const pitch =
      110 + 70 * (0.5 + 0.5 * Math.sin((2 * Math.PI * i) / (sampleRate * 2.3)))
    phase += pitch / sampleRate
    const pulse = phase >= 1 ? 1 : 0
    if (phase >= 1) phase -= 1
    const excitation = pulse + 0.02 * noise()
    const envelope = Math.sin((Math.PI * inSyllable) / syllable)
    let sum = 0
    vowel.forEach((formant, f) => {
      const bandwidth = 80 + 40 * f
      const r = Math.exp((-Math.PI * bandwidth) / sampleRate)
      const a1 = 2 * r * Math.cos((2 * Math.PI * formant) / sampleRate)
      const a2 = -r * r
      const s = states[f] ?? { y1: 0, y2: 0 }
      const y = excitation + a1 * s.y1 + a2 * s.y2
      s.y2 = s.y1
      s.y1 = y
      sum += y / (f + 1)
    })
    out[i] = sum * envelope
  }
  return out
}

/** RMS of the whole buffer, in dBFS. */
export function rmsDbfs(samples: Float32Array): number {
  let sum = 0
  for (const s of samples) sum += s * s
  return 20 * Math.log10(Math.sqrt(sum / Math.max(1, samples.length)) || 1e-9)
}

/**
 * Gentle levelling: a soft knee (tanh) takes the tops off, then the peak is set
 * to the ceiling, which makes the body louder. The drive is raised from a light
 * compression until the RMS target is reached. In place.
 */
function levelTo(
  samples: Float32Array,
  target: { peakDbfs: number; rmsDbfs: number },
): void {
  const original = Float32Array.from(samples)
  normalize(original, 1)
  const ceiling = 10 ** (target.peakDbfs / 20)
  const wanted = 10 ** (target.rmsDbfs / 20)
  let drive = 10 ** (1 / 20)
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < samples.length; i++)
      samples[i] = Math.tanh((original[i] ?? 0) * drive)
    normalize(samples, ceiling)
    const got = 10 ** (rmsDbfs(samples) / 20)
    if (got >= wanted) return
    drive = Math.min(drive * Math.max(1.2, wanted / got), 64)
  }
}

function normalize(samples: Float32Array, peak: number): void {
  let max = 0
  for (const s of samples) max = Math.max(max, Math.abs(s))
  if (max === 0) return
  const gain = peak / max
  for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] ?? 0) * gain
}

function fade(samples: Float32Array, length: number): void {
  const n = Math.min(length, Math.floor(samples.length / 2))
  for (let i = 0; i < n; i++) {
    const g = i / n
    const end = samples.length - 1 - i
    samples[i] = (samples[i] ?? 0) * g
    samples[end] = (samples[end] ?? 0) * g
  }
}
