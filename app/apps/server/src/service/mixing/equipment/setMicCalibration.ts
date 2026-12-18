import { getProfile } from './getProfile'
import { saveMicChange } from './saveMicChange'
import type { CalibrationRow, CalibrationSummary, MicProfile } from './types'

/** Stores an imported calibration and its table on a mic profile; null removes them. */
export function setMicCalibration(
  idOrName: string,
  calibration: { summary: CalibrationSummary; rows: CalibrationRow[] } | null,
): MicProfile {
  const { calibration: _old, ...mic } = getProfile(idOrName, 'mic')
  return saveMicChange(
    calibration ? { ...mic, calibration: calibration.summary } : mic,
    calibration ? calibration.rows : null,
  )
}
