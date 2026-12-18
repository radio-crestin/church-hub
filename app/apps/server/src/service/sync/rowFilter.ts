import type { SyncEntityType } from '../../db/schema/sync'

export type RowFilter = ReturnType<typeof rowFilter>

/**
 * The SQL that picks `only`'s rows: with no `only`, every row (and no
 * parameter); else the column `IN` a JSON array of one entity type's uuids,
 * which SQLite answers through the column's index.
 */
export function rowFilter(only: ReadonlySet<string> | undefined) {
  return {
    where: (column: string) =>
      only ? `${column} IN (SELECT value FROM json_each(?))` : '1',
    params: (type: SyncEntityType): string[] => {
      if (!only) return []
      const prefix = `${type}:`
      return [
        JSON.stringify(
          [...only]
            .filter((key) => key.startsWith(prefix))
            .map((key) => key.slice(prefix.length)),
        ),
      ]
    },
  }
}
