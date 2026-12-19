import { framePeaks } from './framePeaks'
import { growthDbPerS } from './growthDbPerS'
import { round } from './spectrumMath'
import { trackPeaks } from './trackPeaks'
import {
  DETECT_DEFAULTS,
  type DetectOptions,
  type FeedbackCandidate,
  type SpectrumFrame,
} from './types'

const geometricMean = (values: number[]) =>
  Math.exp(values.reduce((s, v) => s + Math.log(v), 0) / values.length)

/**
 * Feedback in a run of analyser frames, worst (loudest) first: a narrow peak far above its neighbours, staying put
 * from frame to frame, with no harmonics (a voice or an instrument has them), growing or holding while the gain is up.
 */
export function detectFeedback(
  frames: SpectrumFrame[],
  options: Partial<DetectOptions> = {},
): FeedbackCandidate[] {
  const o = { ...DETECT_DEFAULTS, ...options }
  if (frames.length === 0) return []
  const tracks = trackPeaks(
    frames.map((frame) => framePeaks(frame, o)),
    o.mergeOctaves,
  )
  const candidates: FeedbackCandidate[] = []
  for (const track of tracks) {
    const persistence = track.hits.length / frames.length
    const last = track.hits[track.hits.length - 1]
    if (persistence < o.minPersistence || !last) continue
    const growth = growthDbPerS(
      track.hits.map((h) => ({
        atMs: frames[h.frame]?.atMs ?? 0,
        db: h.peak.db,
      })),
    )
    candidates.push({
      hz: round(geometricMean(track.hits.map((h) => h.peak.hz)), 1),
      levelDb: round(last.peak.db, 1),
      prominenceDb: round(last.peak.prominenceDb, 1),
      harmonicDb: round(last.peak.harmonicDb, 1),
      persistence: round(persistence, 2),
      growthDbPerS: round(growth, 1),
      verdict: growth >= o.runawayDbPerS ? 'feedback' : 'ringing',
    })
  }
  return candidates.sort((a, b) => b.levelDb - a.levelDb)
}
