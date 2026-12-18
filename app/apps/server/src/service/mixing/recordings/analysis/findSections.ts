import { SILENT_DBFS, WINDOW_MS } from './analysisConstants'
import { round1 } from './round1'
import type { Section } from './types'

export interface SectionOptions {
  /** Gaps shorter than this are joined. Default: 1% of the length, 2-10 s. */
  gapMs?: number
  /** Shorter sections are left out, unless nothing is longer. Default: 1% of the length, 1-10 s. */
  minMs?: number
  /** At most this many, the longest, in time order. */
  max?: number
}

/** 1% of the length, between `lo` and `hi` ms: a short take keeps its 2 s pauses, a long service joins its phrases. */
const scaled = (windows: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, windows * WINDOW_MS * 0.01))

/**
 * The sections with signal: stretches louder than the quiet between them, joined across short gaps, long enough to
 * loop, at most `max` of them (the longest, and always the loudest; `more` counts the rest).
 */
export function findSections(
  mix: Float32Array,
  fromMs = 0,
  options: SectionOptions = {},
): { sections: Section[]; more: number } {
  if (mix.length === 0) return { sections: [], more: 0 }
  const {
    gapMs = scaled(mix.length, 2000, 10_000),
    minMs = scaled(mix.length, 1000, 10_000),
    max = 12,
  } = options
  const sorted = Float32Array.from(mix).sort()
  const floor = sorted[Math.floor(sorted.length * 0.1)] as number
  const loud = sorted[Math.floor(sorted.length * 0.9)] as number
  // Above the quiet between parts, and never more than 20 dB under the loud ones (sound that never stops).
  const threshold = Math.max(
    SILENT_DBFS + 10,
    Math.min(loud - 20, floor + Math.max(6, (loud - floor) / 3)),
  )
  const found: Array<{ start: number; end: number; peak: number }> = []
  mix.forEach((db, i) => {
    if (db <= threshold) return
    const last = found.at(-1)
    if (last && (i - last.end) * WINDOW_MS < gapMs) {
      last.end = i + 1
      last.peak = Math.max(last.peak, db)
    } else {
      found.push({ start: i, end: i + 1, peak: db })
    }
  })
  if (found.length === 0) return { sections: [], more: 0 }
  const long = found.filter((s) => (s.end - s.start) * WINDOW_MS >= minMs)
  const all = long.length ? long : found
  const loudest = all.reduce((a, b) => (b.peak > a.peak ? b : a))
  const kept = [...all]
    .sort((a, b) => b.end - b.start - (a.end - a.start) || b.peak - a.peak)
    .slice(0, max)
  if (!kept.includes(loudest)) kept[kept.length - 1] = loudest
  kept.sort((a, b) => a.start - b.start)
  return {
    sections: kept.map((s) => ({
      startMs: fromMs + s.start * WINDOW_MS,
      endMs: fromMs + s.end * WINDOW_MS,
      peakDb: round1(s.peak),
      ...(s === loudest && { loudest: true as const }),
    })),
    more: all.length - kept.length,
  }
}
