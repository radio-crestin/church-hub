import { asc } from 'drizzle-orm'

import { toEquipmentProfile } from './toEquipmentProfile'
import type { EquipmentProfile } from './types'
import { getDatabase } from '../../../db'
import { mixingEquipmentProfiles } from '../../../db/schema/mixing-equipment-profiles'

/** Every saved profile, by id. */
export function listSavedProfiles(): EquipmentProfile[] {
  return getDatabase()
    .select()
    .from(mixingEquipmentProfiles)
    .orderBy(asc(mixingEquipmentProfiles.id))
    .all()
    .map(toEquipmentProfile)
}
