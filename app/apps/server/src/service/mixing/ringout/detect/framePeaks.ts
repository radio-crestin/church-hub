import { neighbourhoodDb } from './neighbourhoodDb'
import { refineHz } from './refineHz'
import { levelAt, medianOf } from './spectrumMath'
import type { DetectOptions, Peak, SpectrumFrame } from './types'

/** A howl is a lone sine; a note has overtones (2×, 3×) or is one (½×, ⅓× of its fundamental). */
const HARMONIC_RATIOS = [2, 3, 1 / 2, 1 / 3]

/** Local maxima that stand out from their neighbourhood and the frame, and are not part of a harmonic series. */
export function framePeaks(frame: SpectrumFrame, o: DetectOptions): Peak[] {
  const { hz, db } = frame
  const median = medianOf(db)
  const peaks: Peak[] = []
  for (let i = 1; i < db.length - 1; i++) {
    const level = db[i] as number
    if (!(level > (db[i - 1] as number) && level >= (db[i + 1] as number)))
      continue
    if (level - median < o.minAboveMedianDb) continue
    const prominence = level - neighbourhoodDb(hz, db, i)
    if (prominence < o.minProminenceDb) continue
    const peakHz = refineHz(hz, db, i)
    const related = HARMONIC_RATIOS.map((r) => levelAt(hz, db, peakHz * r))
    const harmonic = level - Math.max(...related)
    if (harmonic < o.minHarmonicDb) continue
    peaks.push({
      hz: peakHz,
      db: level,
      prominenceDb: prominence,
      harmonicDb: harmonic,
    })
  }
  return peaks
}
