import { reconcileWorkspaceLayout } from './reconcileWorkspaceLayout'
import { readWorkspaceLayout, writeWorkspaceLayout } from './workspaceStorage'
import type { WorkspaceColumn, WorkspaceLayout } from '../types'

/**
 * Moves the panels of `former`, a column the page no longer has by default, to
 * where `fallback` puts them now, in a stored arrangement where nobody touched
 * that column: it still holds just its own panels. The rest stays as arranged.
 */
export function moveUntouchedColumn(
  workspaceId: string,
  former: WorkspaceColumn,
  fallback: WorkspaceLayout,
): void {
  const stored = readWorkspaceLayout(workspaceId)
  const columns = stored?.columns.filter(
    (column) =>
      column.id !== former.id ||
      column.panelIds.join('|') !== former.panelIds.join('|'),
  )
  if (!stored || !columns || columns.length === stored.columns.length) return
  writeWorkspaceLayout(
    workspaceId,
    reconcileWorkspaceLayout({ columns }, fallback, former.panelIds),
  )
}
