import { sizesStorageKey } from './workspaceStorage'

/**
 * Reads the widths the device keeps for these columns (react-resizable-panels'
 * own entry: column id to percent), and forgets them when `take` says so.
 */
export function takeStoredColumnSizes(
  workspaceId: string,
  columnIds: string[],
  take: (sizes: Record<string, number>) => boolean,
): void {
  const key = [
    'react-resizable-panels',
    sizesStorageKey(workspaceId, 'columns'),
    ...columnIds,
  ].join(':')
  const stored = window.localStorage.getItem(key)
  if (stored && take(JSON.parse(stored) as Record<string, number>)) {
    window.localStorage.removeItem(key)
  }
}
