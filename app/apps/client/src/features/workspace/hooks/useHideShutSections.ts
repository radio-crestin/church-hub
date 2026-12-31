import { useLayoutEffect, useRef } from 'react'

import { takeStoredColumnSizes } from '../service/takeStoredColumnSizes'
import type { WorkspaceColumn, WorkspacePanel } from '../types'

/**
 * Up to v0.1.129 the last column was hidden whole, from its divider: the
 * device kept it at no width. Its sections start hidden instead, so a page
 * someone had cleared doesn't fill up again with the update.
 */
export function useHideShutSections(
  workspaceId: string,
  columns: WorkspaceColumn[],
  panelsById: Map<string, WorkspacePanel>,
  isStacked: boolean,
) {
  const isDone = useRef(false)
  useLayoutEffect(() => {
    if (isDone.current || isStacked) return
    isDone.current = true
    const isShut = (column: WorkspaceColumn, sizes: Record<string, number>) =>
      sizes[column.id] === 0 &&
      column.panelIds.every((id) => panelsById.get(id)?.section)
    takeStoredColumnSizes(
      workspaceId,
      columns.map(({ id }) => id),
      (sizes) => {
        const shut = columns.filter((column) => isShut(column, sizes))
        for (const id of shut.flatMap(({ panelIds }) => panelIds)) {
          panelsById.get(id)?.section?.setShown(false)
        }
        return shut.length > 0
      },
    )
  }, [workspaceId, columns, panelsById, isStacked])
}
