import { columnSizesKey } from './workspaceStorage'

/** The widths the device keeps for these columns: column id to percent. */
export function readStoredColumnSizes(
  workspaceId: string,
  columnIds: string[],
): Record<string, number> {
  const stored = window.localStorage.getItem(
    columnSizesKey(workspaceId, columnIds),
  )
  return stored ? (JSON.parse(stored) as Record<string, number>) : {}
}
