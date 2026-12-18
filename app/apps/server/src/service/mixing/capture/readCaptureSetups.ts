import { asc } from 'drizzle-orm'

import { toCaptureSetup } from './toCaptureSetup'
import type { CaptureSetup } from './types'
import { getDatabase } from '../../../db'
import { mixingCaptureSetups } from '../../../db/schema/mixing-capture-setups'

/** Every capture setup, the oldest first. */
export function readCaptureSetups(): CaptureSetup[] {
  return getDatabase()
    .select()
    .from(mixingCaptureSetups)
    .orderBy(asc(mixingCaptureSetups.createdAt), asc(mixingCaptureSetups.id))
    .all()
    .map(toCaptureSetup)
}
