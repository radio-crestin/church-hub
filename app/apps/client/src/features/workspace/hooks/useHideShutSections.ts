import { useLayoutEffect, useRef, useState } from 'react'

import { readStoredColumnSizes } from '../service/readStoredColumnSizes'
import { columnSizesKey } from '../service/workspaceStorage'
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
  const [shut, setShut] = useState<{ columnIds: string[]; ids: string[] }>()
  // Read while rendering, before the columns are there: once they are, they
  // save their own widths at once.
  if (!shut && !isStacked) {
    const columnIds = columns.map(({ id }) => id)
    const sizes = readStoredColumnSizes(workspaceId, columnIds)
    const ids = columns
      .filter(
        ({ id, panelIds }) =>
          sizes[id] === 0 &&
          panelIds.every((panelId) => panelsById.get(panelId)?.section),
      )
      .flatMap(({ panelIds }) => panelIds)
    setShut({ columnIds, ids })
  }
  const isDone = useRef(false)
  useLayoutEffect(() => {
    if (isDone.current || !shut) return
    isDone.current = true
    if (shut.ids.length === 0) return
    for (const id of shut.ids) panelsById.get(id)?.section?.setShown(false)
    window.localStorage.removeItem(columnSizesKey(workspaceId, shut.columnIds))
  }, [shut, workspaceId, panelsById])
}
