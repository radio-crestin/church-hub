import { toCalibrationRow } from './toCalibrationRow'
import type { CalibrationRow } from './types'

/** Triplets or pairs from one long run of numbers (an RTF table turned into text loses its rows). */
export function rowsFromFlat(numbers: number[]): CalibrationRow[] {
  let best: CalibrationRow[] = []
  for (const width of [3, 2]) {
    for (let start = 0; start < width; start++) {
      const usable: CalibrationRow[] = []
      for (let i = start; i + width <= numbers.length; i += width) {
        const row = toCalibrationRow(numbers.slice(i, i + width))
        const last = usable[usable.length - 1]
        if (row[0] <= 0 || (last && row[0] <= last[0]) || Math.abs(row[1]) > 60)
          break
        usable.push(row)
      }
      if (usable.length > best.length) best = usable
    }
  }
  return best
}
