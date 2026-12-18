import { SILENT_DBFS } from './analysisConstants'
import { formatClock } from './formatClock'
import type { TrackLevels } from './types'

/** What a sound engineer would say about a track's levels; empty when it looks fine, ['silent'] when nothing is on it. */
export function trackFindings(
  levels: Omit<TrackLevels, 'windows' | 'peaks'>,
): string[] {
  if (levels.peakDbfs <= SILENT_DBFS) return ['silent']
  const notes: string[] = []
  if (levels.clippedSamples > 0) {
    notes.push(
      `clips (${levels.clippedSamples} samples at full scale, first at ${formatClock(levels.firstClipMs ?? 0)}): lower the gain`,
    )
  } else if (levels.peakDbfs > -1) {
    notes.push(`peaks at ${levels.peakDbfs} dBFS: almost no headroom`)
  }
  if (levels.peakDbfs < -30) {
    notes.push(
      `low: peaks at ${levels.peakDbfs} dBFS, about ${Math.round(-18 - levels.peakDbfs)} dB more gain would bring it near -18`,
    )
  }
  if (Math.abs(levels.dcOffset) > 0.01) {
    notes.push(`DC offset ${levels.dcOffset}`)
  }
  if (levels.noiseFloorDbfs > -50 && levels.activePercent < 90) {
    notes.push(`noisy: ${levels.noiseFloorDbfs} dBFS between notes`)
  }
  return notes
}
