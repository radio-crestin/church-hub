import { join } from 'node:path'

import { measurementDir } from './measurementDir'
import { readJsonOrNull } from './readJsonOrNull'
import type { MeasurementResults } from './types'

/** A measurement's results.json, or null when it has none. */
export function readMeasurementResults(
  roomId: string,
  measurementId: string,
): MeasurementResults | null {
  return readJsonOrNull(
    join(measurementDir(roomId, measurementId), 'results.json'),
  )
}
