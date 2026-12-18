import type { ResponseCurve, SpeakerResponse } from './types'

/**
 * A speaker's measured and target curves for the chart, moved so the target
 * level sits on 0 dB: what is above the line is too loud, below too quiet.
 * A flat target is the 0 dB line itself, so it comes back as null.
 */
/** A target varying less than this is flat. */
const FLAT_DB = 0.1

export function speakerCurves(speaker: SpeakerResponse): {
  measured: ResponseCurve
  target: ResponseCurve | null
} {
  const target = speaker.targetDb
  const ref = target?.length
    ? target.reduce((sum, db) => sum + db, 0) / target.length
    : 0
  const shift = (db: number[]) => db.map((v) => v - ref)
  return {
    measured: { freqHz: speaker.freqHz, db: shift(speaker.measuredDb) },
    target:
      target && Math.max(...target) - Math.min(...target) >= FLAT_DB
        ? { freqHz: speaker.freqHz, db: shift(target) }
        : null,
  }
}
