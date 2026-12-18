import { MAX_RELATIVE_DB, MIN_POINTS } from './calibrationLimits'
import { downsampleResponse } from './downsampleResponse'
import { ends } from './ends'
import { findTables } from './findTables'
import { firstLongest } from './firstLongest'
import { interpolate } from './interpolate'
import { isIncreasing } from './isIncreasing'
import { maxAbs } from './maxAbs'
import type { EquipmentFile, ResponsePoint } from './types'
import { MixingInputError } from '../console/mixingErrors'

/**
 * A mic's frequency response read from a datasheet curve or a measurement
 * (any calibration format), normalised to 0 dB at 1 kHz and thinned to at
 * most 200 log-spaced points.
 */
export async function parseMicResponse(file: EquipmentFile): Promise<{
  points: ResponsePoint[]
  minHz: number
  maxHz: number
  member: string | null
  warnings: string[]
}> {
  const found = await findTables(file)
  if (!found.length) {
    throw new MixingInputError(
      `No response table (frequency, dB) found in ${file.fileName}`,
    )
  }
  const { name, rows } = firstLongest(found)
  if (rows.length < MIN_POINTS) {
    throw new MixingInputError(
      `${name}: only ${rows.length} 'frequency dB' rows found (need at least ${MIN_POINTS})`,
    )
  }
  if (!isIncreasing(rows)) {
    throw new MixingInputError(
      `${name}: frequencies are not strictly increasing`,
    )
  }
  const freqs = rows.map((row) => row[0])
  const levels = rows.map((row) => row[1])
  const at1k = interpolate(
    Math.log10(1000),
    freqs.map((f) => Math.log10(f)),
    levels,
  )
  const relative = levels.map((level) => level - at1k)
  if (maxAbs(relative) > MAX_RELATIVE_DB) {
    throw new MixingInputError(
      `${name}: levels span more than ±${MAX_RELATIVE_DB} dB around 1 kHz: not a mic response`,
    )
  }
  const [first, last] = ends(freqs)
  const warnings =
    first <= 1000 && last >= 1000
      ? []
      : [
          `covers ${first}-${last} Hz, not 1 kHz: 0 dB is the nearest end instead`,
        ]
  return {
    points: downsampleResponse(freqs, relative),
    minHz: first,
    maxHz: last,
    member: name === file.fileName ? null : name,
    warnings,
  }
}
