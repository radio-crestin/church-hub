import { rmSync } from 'node:fs'
import { join } from 'node:path'

import { measurementDir } from './measurementDir'

/** Removes a measurement's corrections.json: nothing applied from it is left to undo. */
export function deleteMeasurementCorrections(
  roomId: string,
  measurementId: string,
): void {
  rmSync(join(measurementDir(roomId, measurementId), 'corrections.json'), {
    force: true,
  })
}
