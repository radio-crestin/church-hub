import { join } from 'node:path'

import { measurementDir } from './measurementDir'
import { readJsonOrNull } from './readJsonOrNull'
import type { MeasurementSession } from './types'

/** A measurement's session.json, or null when it has none. */
export function readMeasurementSession(
  roomId: string,
  measurementId: string,
): MeasurementSession | null {
  return readJsonOrNull(
    join(measurementDir(roomId, measurementId), 'session.json'),
  )
}
