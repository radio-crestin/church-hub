import type { PerformerSettingsRow } from './takeBandSettings'
import { getDatabase } from '../../../db'
import { mixingPerformerSettings } from '../../../db/schema/mixing-performers'

/** Puts saved channel settings taken moments ago back as they were: a removed band song's Undo. */
export function insertPerformerSettingsRows(
  rows: PerformerSettingsRow[],
): void {
  if (rows.length === 0) return
  getDatabase()
    .insert(mixingPerformerSettings)
    .values(rows)
    .onConflictDoNothing()
    .run()
}
