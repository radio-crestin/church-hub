import { getRawDatabase } from '../../../db'

/**
 * The songs of these sources now follow `sourceId`, which took their place
 * and knows its songs by the same ids: they stay linked, and are never
 * found lacking from it.
 */
export function relinkSourceSongs(
  replaced: readonly string[],
  sourceId: string,
): void {
  const relink = getRawDatabase().query(
    'UPDATE songs SET source_id = ? WHERE source_id = ?',
  )
  for (const oldId of replaced) relink.run(sourceId, oldId)
}
