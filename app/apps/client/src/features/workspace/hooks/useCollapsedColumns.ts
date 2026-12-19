import { useCallback, useEffect, useRef } from 'react'
import type { Layout, useGroupRef } from 'react-resizable-panels'

import { withColumnSize } from '../service/withColumnSize'
import type { WorkspaceColumn } from '../types'

/** What a page can ask of its workspace: bring back a panel whose column was dragged shut. */
export interface WorkspaceControl {
  showPanel: (panelId: string) => void
}

/**
 * Which panels sit in a column dragged (or toggled) to nothing, told to the
 * page so its own buttons show them as hidden, and `showPanel` to bring
 * such a column back at the width it last had, or its default.
 */
export function useCollapsedColumns(
  groupRef: ReturnType<typeof useGroupRef>,
  columns: WorkspaceColumn[],
  defaultSizes: string[] | undefined,
  onHiddenPanelsChange: ((panelIds: string[]) => void) | undefined,
) {
  const openSizes = useRef<Record<string, number>>({})
  const reported = useRef<string | null>(null)

  const report = useCallback(
    (layout: Layout) => {
      for (const [id, size] of Object.entries(layout)) {
        if (size > 0) openSizes.current[id] = size
      }
      const hidden = columns
        .filter((column) => layout[column.id] === 0)
        .flatMap((column) => column.panelIds)
      const key = hidden.join('|')
      if (key === reported.current) return
      reported.current = key
      onHiddenPanelsChange?.(hidden)
    },
    [columns, onHiddenPanelsChange],
  )

  // The stored sizes can open a column shut, and a column comes and goes
  // with its panels: read the group again whenever the columns change.
  useEffect(() => {
    const group = groupRef.current
    if (group) report(group.getLayout())
  }, [groupRef, report])

  const showPanel = useCallback(
    (panelId: string) => {
      const group = groupRef.current
      const index = columns.findIndex((column) =>
        column.panelIds.includes(panelId),
      )
      if (!group || index < 0) return
      const { id } = columns[index]
      const layout = group.getLayout()
      if ((layout[id] ?? 0) > 0) return
      const size =
        openSizes.current[id] ??
        (Number.parseFloat(defaultSizes?.[index] ?? '') || 100 / columns.length)
      group.setLayout(withColumnSize(layout, id, size))
    },
    [groupRef, columns, defaultSizes],
  )

  return { report, showPanel }
}
