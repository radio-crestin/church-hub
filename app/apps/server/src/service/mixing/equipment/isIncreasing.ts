import type { CalibrationRow } from './types'

/** Whether the rows' frequencies strictly increase. */
export function isIncreasing(rows: CalibrationRow[]): boolean {
  return rows.every((row, i) => i === 0 || row[0] > (rows[i - 1]?.[0] ?? 0))
}
