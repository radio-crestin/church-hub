import { join } from 'node:path'

import { MixingInputError } from '../../console/mixingErrors'
import { roomDir } from '../../rooms/roomDir'

/** A measurement's folder in its room's: session.json, results.json, corrections.json and the captures. */
export function measurementDir(roomId: string, measurementId: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(measurementId)) {
    throw new MixingInputError(`Not a measurement id: "${measurementId}"`)
  }
  return join(roomDir(roomId), 'measurements', measurementId)
}
