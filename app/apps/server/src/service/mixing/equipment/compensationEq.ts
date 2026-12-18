import { hzText } from './hzText'
import { qFromOctaves } from './qFromOctaves'
import { round } from './round'
import { summarizeResponse } from './summarizeResponse'
import type { EqBand, ResponsePoint } from './types'

const MAX_COMPENSATION_DB = 6

/**
 * A starting EQ that takes back half of each bump and dip the mic adds
 * (capped at ±6 dB), so the channel starts near the source's own sound. Only
 * a starting point: the presence peak is often why the mic was chosen.
 */
export function compensationEq(points: ResponsePoint[]): EqBand[] {
  return summarizeResponse(points)
    .features.filter((f) => f.hz >= 150 && Math.abs(f.db) >= 3)
    .map(
      (f): EqBand => ({
        type: 'peq',
        hz: f.hz,
        gainDb: round(
          Math.max(
            -MAX_COMPENSATION_DB,
            Math.min(MAX_COMPENSATION_DB, -f.db / 2),
          ),
        ),
        q: qFromOctaves(f.widthOct),
        why: `the mic ${f.kind === 'peak' ? 'adds' : 'loses'} ${Math.abs(f.db)} dB around ${hzText(f.hz)}; take back half`,
      }),
    )
}
