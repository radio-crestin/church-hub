import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingCaptureSetups } from '../../../db/schema/mixing-capture-setups'

export function deleteCaptureSetup(setupId: string): void {
  getDatabase()
    .delete(mixingCaptureSetups)
    .where(eq(mixingCaptureSetups.id, setupId))
    .run()
}
