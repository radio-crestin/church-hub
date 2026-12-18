import { eq } from 'drizzle-orm'

import { toEquipmentProfile } from './toEquipmentProfile'
import type { EquipmentProfile } from './types'
import { getDatabase } from '../../../db'
import { mixingEquipmentProfiles } from '../../../db/schema/mixing-equipment-profiles'

/** A saved profile by its id, or null. */
export function findSavedProfile(id: string): EquipmentProfile | null {
  const row = getDatabase()
    .select()
    .from(mixingEquipmentProfiles)
    .where(eq(mixingEquipmentProfiles.id, id))
    .get()
  return row ? toEquipmentProfile(row) : null
}
