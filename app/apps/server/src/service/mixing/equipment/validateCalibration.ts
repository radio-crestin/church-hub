import { MAX_ABS_DB, MIN_POINTS, WARN_ABS_DB } from './calibrationLimits'
import { ends } from './ends'
import { isIncreasing } from './isIncreasing'
import { maxAbs } from './maxAbs'
import type { CalibrationRow } from './types'

/** What makes a calibration table unusable (problems) or doubtful (warnings). */
export function validateCalibration(rows: CalibrationRow[]): {
  problems: string[]
  warnings: string[]
} {
  const problems: string[] = []
  const warnings: string[] = []
  if (rows.length < MIN_POINTS) {
    problems.push(
      `only ${rows.length} 'frequency dB' rows found (need at least ${MIN_POINTS})`,
    )
    return { problems, warnings }
  }
  if (!isIncreasing(rows))
    problems.push('frequencies are not strictly increasing')
  const worst = maxAbs(rows.map((row) => row[1]))
  if (worst > MAX_ABS_DB) {
    problems.push(
      `a correction of ${worst.toFixed(1)} dB is not plausible for a measurement mic (limit ±${MAX_ABS_DB} dB)`,
    )
  } else if (worst > WARN_ABS_DB) {
    warnings.push(
      `corrections reach ${worst.toFixed(1)} dB: check this is the right file`,
    )
  }
  const [first, last] = ends(rows.map(([hz]) => hz))
  if (first > 40)
    warnings.push(
      `starts at ${first.toFixed(0)} Hz: bass below it is not corrected`,
    )
  if (last < 15000)
    warnings.push(
      `ends at ${last.toFixed(0)} Hz: treble above it is not corrected`,
    )
  const phases = rows.flatMap(([, , phase]) =>
    phase === undefined ? [] : [phase],
  )
  if (phases.length && phases.length !== rows.length) {
    warnings.push('phase is missing on some rows: phase correction is off')
  } else if (phases.length && maxAbs(phases) > 360) {
    warnings.push('phase values beyond ±360°: phase correction is off')
  }
  return { problems, warnings }
}
