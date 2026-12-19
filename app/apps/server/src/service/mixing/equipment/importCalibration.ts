import { getProfile } from './getProfile'
import { type CalibrationOptions, parseCalibration } from './parseCalibration'
import { readEquipmentFile } from './readEquipmentFile'
import { setMicCalibration } from './setMicCalibration'
import type {
  CalibrationSummary,
  EquipmentFileSource,
  MicProfile,
} from './types'

/**
 * Imports a measurement mic's calibration file (pasted, downloaded, from a
 * path or uploaded) into its profile, replacing the one before.
 */
export async function importCalibration(
  micIdOrName: string,
  from: EquipmentFileSource,
  options: CalibrationOptions = {},
): Promise<{ mic: MicProfile; calibration: CalibrationSummary }> {
  const { id } = getProfile(micIdOrName, 'mic')
  const parsed = await parseCalibration(await readEquipmentFile(from), options)
  return { mic: setMicCalibration(id, parsed), calibration: parsed.summary }
}
