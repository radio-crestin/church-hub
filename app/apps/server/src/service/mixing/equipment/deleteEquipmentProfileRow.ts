import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingEquipmentProfiles } from '../../../db/schema/mixing-equipment-profiles'

export function deleteEquipmentProfileRow(id: string): void {
  getDatabase()
    .delete(mixingEquipmentProfiles)
    .where(eq(mixingEquipmentProfiles.id, id))
    .run()
}
