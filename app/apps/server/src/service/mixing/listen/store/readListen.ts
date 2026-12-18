import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingListens } from '../../../../db/schema/mixing'
import type { KeptListen, ListenMode } from '../types'

/** The console's listen as kept, or null. */
export function readListen(consoleId: string): KeptListen | null {
  const row = getDatabase()
    .select()
    .from(mixingListens)
    .where(eq(mixingListens.consoleId, consoleId))
    .get()
  if (!row) return null
  return {
    consoleId: row.consoleId,
    id: row.id,
    strip: row.strip,
    label: row.label,
    soloSwitch: row.soloSwitch,
    mode: row.mode as ListenMode | null,
    modeAddress: row.modeAddress,
    since: row.since.getTime(),
    by: JSON.parse(row.by),
    saved: JSON.parse(row.saved),
  }
}
