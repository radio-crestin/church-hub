import type { EquipmentProfile } from './types'
import type { mixingEquipmentProfiles } from '../../../db/schema/mixing-equipment-profiles'

type Row = typeof mixingEquipmentProfiles.$inferSelect

/** A saved row as its profile (its calibration table stays in the row). */
export function toEquipmentProfile(row: Row): EquipmentProfile {
  return {
    ...JSON.parse(row.data),
    kind: row.kind,
    id: row.id,
    name: row.name,
    ...(row.calibration && { calibration: JSON.parse(row.calibration) }),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  } as EquipmentProfile
}
