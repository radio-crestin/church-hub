import { join } from 'node:path'

import { measurementDir } from './measurementDir'
import type { MeasurementSession } from './types'
import { writeJsonFile } from '../../analysis/writeJsonFile'

/** Writes a measurement's session.json whole, its folder made when new. */
export function upsertMeasurementSession(
  roomId: string,
  measurementId: string,
  value: MeasurementSession,
): void {
  writeJsonFile(
    join(measurementDir(roomId, measurementId), 'session.json'),
    value,
  )
}
