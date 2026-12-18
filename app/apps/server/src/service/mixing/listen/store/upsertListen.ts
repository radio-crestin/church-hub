import { getDatabase } from '../../../../db'
import { mixingListens } from '../../../../db/schema/mixing'
import type { KeptListen } from '../types'

/** Keeps the console's listen as given (one per console). */
export function upsertListen(listen: KeptListen): void {
  const row = {
    id: listen.id,
    strip: listen.strip,
    label: listen.label,
    soloSwitch: listen.soloSwitch,
    mode: listen.mode,
    modeAddress: listen.modeAddress,
    since: new Date(listen.since),
    by: JSON.stringify(listen.by),
    saved: JSON.stringify(listen.saved),
  }
  getDatabase()
    .insert(mixingListens)
    .values({ ...row, consoleId: listen.consoleId })
    .onConflictDoUpdate({ target: mixingListens.consoleId, set: row })
    .run()
}
