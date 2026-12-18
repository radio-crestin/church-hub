import { WINDOW_MS } from './analysisConstants'
import { findSections } from './findSections'
import { formatClock } from './formatClock'
import { levelsBetween } from './levelsBetween'
import { loudnessTimeline } from './loudnessTimeline'
import { mixWindows } from './mixWindows'
import { trackFindings } from './trackFindings'
import { trackLevels } from './trackLevels'
import { trackSpectrum } from './trackSpectrum'
import type { AnalysisJob, AnalyzedTracks } from './types'

/**
 * Every track's levels, tone and findings, the sections with signal (the loudest marked, each track's levels over
 * it) and the mix's loudness over time. Reads every sample: run it in the analysis worker.
 */
export function analyzeTracks(
  job: Extract<AnalysisJob, { kind: 'analyze' }>,
): AnalyzedTracks {
  const { fromMs, toMs, points } = job
  const read = job.tracks.flatMap((track) => {
    const levels = trackLevels(track.path, fromMs, toMs)
    return levels ? [{ track, levels }] : []
  })
  const mix = mixWindows(read.map((r) => r.levels))
  const found = findSections(mix, fromMs)
  const sections = found.sections.map((s, i) => ({
    ...s,
    label: `Section ${i + 1}: ${formatClock(s.startMs)}–${formatClock(s.endMs)}${s.loudest ? ' (loudest)' : ''}`,
  }))
  const loudest = sections.find((s) => s.loudest)
  return {
    toMs: fromMs + mix.length * WINDOW_MS,
    tracks: read.map(({ track, levels }) => {
      const { windows: _, peaks: __, ...rest } = levels
      const findings = trackFindings(rest)
      return {
        index: track.index,
        levels: rest,
        ...(loudest && {
          loudestSection: levelsBetween(
            levels,
            fromMs,
            loudest.startMs,
            loudest.endMs,
          ),
        }),
        spectrum:
          findings[0] === 'silent'
            ? null
            : trackSpectrum(track.path, levels, fromMs),
        findings,
      }
    }),
    sections,
    moreSections: found.more,
    timeline: loudnessTimeline(mix, fromMs, points),
  }
}
