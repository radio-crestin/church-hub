import type { CalibrationRow, EquipmentProfile } from './types'
import { getDatabase } from '../../../db'
import { mixingEquipmentProfiles } from '../../../db/schema/mixing-equipment-profiles'

/**
 * Saves a profile, new or changed. `calibrationTable` replaces the stored
 * table (null drops it); left out, the stored one stays.
 */
export function upsertEquipmentProfile(
  profile: EquipmentProfile,
  calibrationTable?: CalibrationRow[] | null,
): void {
  const {
    kind,
    id,
    name,
    builtIn: _builtIn,
    calibration,
    createdAt,
    updatedAt,
    ...data
  } = profile as EquipmentProfile & { calibration?: unknown }
  const values = {
    kind,
    name,
    data: JSON.stringify(data),
    calibration: calibration ? JSON.stringify(calibration) : null,
    ...(calibrationTable !== undefined && {
      calibrationTable: calibrationTable && JSON.stringify(calibrationTable),
    }),
    updatedAt: new Date(updatedAt),
  }
  getDatabase()
    .insert(mixingEquipmentProfiles)
    .values({ ...values, id, createdAt: new Date(createdAt) })
    .onConflictDoUpdate({ target: mixingEquipmentProfiles.id, set: values })
    .run()
}
