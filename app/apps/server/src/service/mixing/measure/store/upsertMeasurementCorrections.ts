import { join } from 'node:path'

import { measurementDir } from './measurementDir'
import type { MeasurementCorrections } from './types'
import { writeJsonFile } from '../../analysis/writeJsonFile'

/** Writes a measurement's corrections.json whole, its folder made when new. */
export function upsertMeasurementCorrections(
  roomId: string,
  measurementId: string,
  value: MeasurementCorrections,
): void {
  writeJsonFile(
    join(measurementDir(roomId, measurementId), 'corrections.json'),
    value,
  )
}
