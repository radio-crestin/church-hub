import { ends } from './ends'
import { findResponseFeatures } from './findResponseFeatures'
import { normalizeAt1k } from './normalizeAt1k'
import { responseAt } from './responseAt'
import { rollOffHz } from './rollOffHz'
import { SIXTH_OCTAVE_HZ } from './sixthOctaveHz'
import type { ResponsePoint, ResponseSummary } from './types'

/** What the curve does that a channel EQ cares about: roll-offs, presence peak, bumps and dips. */
export function summarizeResponse(points: ResponsePoint[]): ResponseSummary {
  const curve = normalizeAt1k(points)
  const at = (f: number) => responseAt(curve, f)
  const [minHz, maxHz] = ends(curve.map(([f]) => f))
  const grid = SIXTH_OCTAVE_HZ.filter((f) => f >= minHz && f <= maxHz)
  const below = rollOffHz(
    [...grid].reverse().filter((f) => f < 1000),
    at,
  )
  const above = rollOffHz(
    grid.filter((f) => f > 1000),
    at,
  )
  const features = findResponseFeatures(
    grid.filter((f) => f >= 100 && f <= 12000),
    at,
  )
  const presence = features
    .filter((f) => f.kind === 'peak' && f.hz >= 2000 && f.hz <= 10000)
    .sort((a, b) => b.db - a.db)[0]
  return {
    ...(below !== undefined && { lowCutHz: below }),
    ...(above !== undefined && { highCutHz: above }),
    ...(presence && { presencePeak: { hz: presence.hz, db: presence.db } }),
    features,
  }
}
