import { readWorkspaceLayout, writeWorkspaceLayout } from './workspaceStorage'
import type { WorkspaceColumn } from '../types'

/**
 * Moves the panels of `former`, a column the page no longer has by default, to
 * the right of `centerId` in a stored arrangement where nobody touched that
 * column: it still holds just its own panels. They go on top of the last
 * column, or in a new one when the center panel's is the last. The rest stays
 * as arranged.
 */
export function moveUntouchedColumn(
  workspaceId: string,
  former: WorkspaceColumn,
  centerId: string,
): void {
  const stored = readWorkspaceLayout(workspaceId)
  const columns = stored?.columns.filter(
    (column) =>
      column.id !== former.id ||
      column.panelIds.join('|') !== former.panelIds.join('|'),
  )
  if (!stored || !columns || columns.length === stored.columns.length) return
  const last = columns.at(-1)
  if (last && !last.panelIds.includes(centerId)) {
    columns[columns.length - 1] = {
      id: last.id,
      panelIds: [...former.panelIds, ...last.panelIds],
    }
  } else {
    columns.push({ id: `${former.id}-right`, panelIds: former.panelIds })
  }
  writeWorkspaceLayout(workspaceId, { columns })
}
