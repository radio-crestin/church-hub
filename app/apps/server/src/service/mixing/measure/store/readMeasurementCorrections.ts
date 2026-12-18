import { join } from 'node:path'

import { measurementDir } from './measurementDir'
import { readJsonOrNull } from './readJsonOrNull'
import type { MeasurementCorrections } from './types'

/** A measurement's corrections.json, or null when it has none. */
export function readMeasurementCorrections(
  roomId: string,
  measurementId: string,
): MeasurementCorrections | null {
  return readJsonOrNull(
    join(measurementDir(roomId, measurementId), 'corrections.json'),
  )
}
