import { MIN_POINTS } from './calibrationLimits'
import { HEADER, SENS_FACTOR } from './calibrationPatterns'
import { findSerial } from './findSerial'
import { isIncreasing } from './isIncreasing'
import { numbersIn } from './numbersIn'
import { rowsFromFlat } from './rowsFromFlat'
import { rowsFromLines } from './rowsFromLines'
import type { FoundTable } from './types'

/** A text's table and header info: its lines' rows when they hold up, else its numbers read as one flat run. */
export function tableFromText(text: string, name: string): FoundTable {
  const sens = text.match(SENS_FACTOR)
  const info = {
    name,
    sensFactorDb: sens ? Number(sens[1]) : null,
    serial: findSerial(text),
  }
  const rows = rowsFromLines(text)
  if (rows.length >= MIN_POINTS && isIncreasing(rows)) return { ...info, rows }
  const header = HEADER.exec(text)
  const body = header ? text.slice(header.index + header[0].length) : text
  const flat = rowsFromFlat(numbersIn(body))
  return { ...info, rows: flat.length > rows.length ? flat : rows }
}
