import type { CameraDelay } from '../types'

const MATCH_TOLERANCE_S = 0.06
const SEARCH_MIN_S = -1
const SEARCH_MAX_S = 2
const SEARCH_STEP_S = 0.002

function nearest(sorted: number[], target: number): number | undefined {
  let best: number | undefined
  for (const value of sorted) {
    if (
      best === undefined ||
      Math.abs(value - target) < Math.abs(best - target)
    )
      best = value
  }
  return best
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}

const round1 = (value: number) => Math.round(value * 10) / 10

/** The one shift of the flashes against the beeps that matches the most of them, closest. */
function bestShift(beeps: number[], flashes: number[]): number {
  let best = { shift: 0, matches: -1, error: Number.POSITIVE_INFINITY }
  for (
    let shift = SEARCH_MIN_S;
    shift <= SEARCH_MAX_S;
    shift += SEARCH_STEP_S
  ) {
    let matches = 0
    let error = 0
    for (const beep of beeps) {
      const flash = nearest(flashes, beep + shift)
      if (flash === undefined) continue
      const miss = Math.abs(flash - beep - shift)
      if (miss <= MATCH_TOLERANCE_S) {
        matches++
        error += miss
      }
    }
    if (
      matches > best.matches ||
      (matches === best.matches && error < best.error)
    ) {
      best = { shift, matches, error }
    }
  }
  return best.shift
}

/**
 * Pairs each beep with its flash in one camera and turns the pairs into the
 * camera's delay (flash - beep: positive when the picture comes after the
 * sound), under the one shift that matches the most of them.
 */
export function measureDelay(
  beeps: number[],
  flashes: number[],
  expected: number,
  frameMs: number,
): CameraDelay {
  const fail = (problem: string, pairs = 0): CameraDelay => ({
    delayMs: 0,
    jitterMs: 0,
    pairs,
    expected,
    confidence: 'low',
    problem,
  })
  if (beeps.length === 0) return fail('No beep found in the mixer audio.')
  if (flashes.length === 0) return fail('No flash found in this camera.')

  const shift = bestShift(beeps, flashes)
  const deltas: number[] = []
  for (const beep of beeps) {
    const flash = nearest(flashes, beep + shift)
    if (
      flash !== undefined &&
      Math.abs(flash - beep - shift) <= MATCH_TOLERANCE_S
    ) {
      deltas.push((flash - beep) * 1000)
    }
  }
  const center = median(deltas)
  // A pair more than two frames from the others is a misdetection (a reflection, someone walking by).
  const kept = deltas.filter(
    (d) => Math.abs(d - center) <= Math.max(2 * frameMs, 20),
  )
  const minimum = Math.min(5, expected)
  if (kept.length < minimum) {
    return fail(
      `Only ${kept.length} of ${expected} flashes matched a beep (need ${minimum}).`,
      kept.length,
    )
  }

  const delayMs = median(kept)
  const jitterMs = 1.4826 * median(kept.map((d) => Math.abs(d - delayMs)))
  const confidence =
    kept.length >= expected - 1 && jitterMs <= frameMs / 2
      ? 'high'
      : jitterMs <= frameMs
        ? 'medium'
        : 'low'
  return {
    delayMs: round1(delayMs),
    jitterMs: round1(jitterMs),
    pairs: kept.length,
    expected,
    confidence,
    ...(confidence === 'low' && {
      problem: `The flashes disagree by ${Math.round(jitterMs)} ms, more than a frame (${Math.round(frameMs)} ms).`,
    }),
  }
}
