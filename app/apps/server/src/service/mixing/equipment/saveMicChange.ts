import type { CalibrationRow, MicProfile } from './types'
import { upsertEquipmentProfile } from './upsertEquipmentProfile'
import { emitMixingEvent } from '../mixingEvents'

/** Saves a changed mic (a built-in model becomes its saved copy), with its calibration table when given. */
export function saveMicChange(
  mic: MicProfile,
  calibrationTable?: CalibrationRow[] | null,
): MicProfile {
  const now = new Date().toISOString()
  const saved: MicProfile = {
    ...mic,
    createdAt: mic.createdAt || now,
    updatedAt: now,
  }
  delete saved.builtIn
  upsertEquipmentProfile(saved, calibrationTable)
  emitMixingEvent({ type: 'equipment' })
  return saved
}
