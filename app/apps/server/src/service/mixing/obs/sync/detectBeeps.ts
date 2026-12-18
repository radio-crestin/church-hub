export interface BeepDetection {
  /** Seconds from the first sample. */
  onsets: number[]
  /** The tone's level against the quietest half of the recording, in dB. */
  snrDb: number
}

const WINDOW_S = 0.004
const HOP_S = 0.00025
const MIN_GAP_S = 0.3
const MIN_LENGTH_S = 0.015
const DIRECT_S = 0.008

/** The tone's level at `toneHz` (I/Q demodulation over a centred 4 ms window), every 0.25 ms. */
function toneEnvelope(
  samples: Float32Array,
  sampleRate: number,
  toneHz: number,
): { values: Float64Array; hopS: number } {
  const n = samples.length
  const sumI = new Float64Array(n + 1)
  const sumQ = new Float64Array(n + 1)
  const w = (2 * Math.PI * toneHz) / sampleRate
  for (let k = 0; k < n; k++) {
    const sample = samples[k] ?? 0
    sumI[k + 1] = (sumI[k] ?? 0) + sample * Math.cos(w * k)
    sumQ[k + 1] = (sumQ[k] ?? 0) + sample * Math.sin(w * k)
  }
  const half = Math.max(1, Math.round((WINDOW_S * sampleRate) / 2))
  const hop = Math.max(1, Math.round(HOP_S * sampleRate))
  const count = Math.floor(n / hop)
  const values = new Float64Array(count)
  for (let j = 0; j < count; j++) {
    const centre = j * hop
    const from = Math.max(0, centre - half)
    const to = Math.min(n, centre + half)
    const i = (sumI[to] ?? 0) - (sumI[from] ?? 0)
    const q = (sumQ[to] ?? 0) - (sumQ[from] ?? 0)
    values[j] = (2 * Math.hypot(i, q)) / (2 * half)
  }
  return { values, hopS: hop / sampleRate }
}

/** Where the envelope crosses `level` just before index `at`, between samples. */
function crossing(values: Float64Array, at: number, level: number): number {
  if (at === 0) return 0
  const before = values[at - 1] ?? 0
  const after = values[at] ?? 0
  return at - 1 + (after === before ? 1 : (level - before) / (after - before))
}

/**
 * When each test beep starts in the mixer audio: the tone's envelope rises
 * across the window, so it crosses half of the beep's own level (before the
 * room's echoes add to it) where the beep starts.
 */
export function detectBeeps(
  samples: Float32Array,
  sampleRate: number,
  toneHz: number,
): BeepDetection {
  const { values, hopS } = toneEnvelope(samples, sampleRate, toneHz)
  if (values.length === 0) return { onsets: [], snrDb: 0 }
  const sorted = Float64Array.from(values).sort()
  const floor = sorted[Math.floor(sorted.length * 0.5)] ?? 0
  const peak = sorted[Math.floor(sorted.length * 0.999)] ?? 0
  const snrDb = 20 * Math.log10((peak + 1e-12) / (floor + 1e-12))
  // A tone barely above the noise is not a beep.
  if (snrDb < 12) return { onsets: [], snrDb }
  const gate = floor + (peak - floor) * 0.3

  const onsets: number[] = []
  let i = 0
  while (i < values.length) {
    if ((values[i] ?? 0) < gate) {
      i++
      continue
    }
    let end = i
    while (end < values.length && (values[end] ?? 0) >= gate * 0.5) end++
    if ((end - i) * hopS >= MIN_LENGTH_S) {
      const directEnd = Math.min(end, i + Math.round(DIRECT_S / hopS))
      const direct = Math.max(...values.subarray(i, directEnd))
      const half = floor + (direct - floor) * 0.5
      let start = i
      while (start > 0 && (values[start - 1] ?? 0) >= half) start--
      while (start < end && (values[start] ?? 0) < half) start++
      const onset = crossing(values, start, half) * hopS
      const last = onsets[onsets.length - 1]
      if (last === undefined || onset - last >= MIN_GAP_S) onsets.push(onset)
    }
    i = end + 1
  }
  return { onsets, snrDb }
}
