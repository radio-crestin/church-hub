import type { CalibrationRow } from './types'

/** Whether two tables hold the same values. */
export function sameRows(a: CalibrationRow[], b: CalibrationRow[]): boolean {
  return (
    a.length === b.length &&
    a.every((row, i) => row.join(' ') === b[i]?.join(' '))
  )
}
