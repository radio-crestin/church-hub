import { join } from 'node:path'

import { measurementDir } from './measurementDir'
import type { MeasurementResults } from './types'
import { writeJsonFile } from '../../analysis/writeJsonFile'

/** Writes a measurement's results.json whole, its folder made when new. */
export function upsertMeasurementResults(
  roomId: string,
  measurementId: string,
  value: MeasurementResults,
): void {
  writeJsonFile(
    join(measurementDir(roomId, measurementId), 'results.json'),
    value,
  )
}
