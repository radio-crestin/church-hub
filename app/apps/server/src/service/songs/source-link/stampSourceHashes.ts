import { fillContentHashes } from './fillContentHashes'
import { getRawDatabase } from '../../../db'

/**
 * Songs a source just gave (those with no source are left alone) get their
 * source hash: their lyrics as the source gave them, so a later change from
 * it can tell whether anyone changed them here since.
 */
export function stampSourceHashes(songIds: readonly number[]): void {
  fillContentHashes()
  const db = getRawDatabase()
  const stamp = db.query(
    `UPDATE songs SET source_hash = content_hash
     WHERE id = ? AND source_id IS NOT NULL AND source_hash IS NULL`,
  )
  db.transaction(() => {
    for (const id of songIds) stamp.run(id)
  }).immediate()
}
