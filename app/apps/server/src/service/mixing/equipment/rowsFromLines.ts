import { ROW_START, SENS_FACTOR } from './calibrationPatterns'
import { numbersIn } from './numbersIn'
import { splitLines } from './splitLines'
import { toCalibrationRow } from './toCalibrationRow'
import type { CalibrationRow } from './types'

const COMMENT_STARTS = ['*', '#', ';', '"', "'", '//']

/** "freq dB [phase]" rows from line-structured text (REW .cal/.frd, CSV); headers and comments skipped. */
export function rowsFromLines(text: string): CalibrationRow[] {
  const rows: CalibrationRow[] = []
  for (const raw of splitLines(text)) {
    const line = raw.trim()
    if (
      !line ||
      COMMENT_STARTS.some((start) => line.startsWith(start)) ||
      SENS_FACTOR.test(line) ||
      !ROW_START.test(line)
    )
      continue
    // A comma is a separator when the line also has decimal points, else it is the decimal mark.
    const normalised =
      line.includes(',') && line.includes('.')
        ? line.replaceAll(',', ' ')
        : line.replaceAll(',', '.')
    const values = numbersIn(normalised)
    if (values.length >= 2 && (values[0] ?? 0) > 0)
      rows.push(toCalibrationRow(values))
  }
  return rows
}
