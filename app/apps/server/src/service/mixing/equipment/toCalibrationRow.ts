import type { CalibrationRow } from './types'

/** The first two or three of a line's numbers as a row (the caller checked there are two). */
export function toCalibrationRow(values: number[]): CalibrationRow {
  const [hz = 0, db = 0, phase] = values
  return phase === undefined ? [hz, db] : [hz, db, phase]
}
