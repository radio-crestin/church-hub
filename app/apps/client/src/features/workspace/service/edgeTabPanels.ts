import type { WorkspaceLayout, WorkspacePanel } from '../types'

/** Where a closed panel's tab sits: on a side of the workspace, or at the foot of its left side. Never under it: the panels keep the whole height. */
export type WorkspaceEdge = 'left' | 'right' | 'below'

/**
 * The panels with a tab on each edge (`edgeTab`), by where they sit in the
 * arrangement around `centerId`, the panel that is always open: its own
 * column's below, the columns' before it on the left, after it on
 * the right.
 */
export function edgeTabPanels(
  layout: WorkspaceLayout,
  panels: ReadonlyMap<string, WorkspacePanel>,
  centerId: string,
): Record<WorkspaceEdge, WorkspacePanel[]> {
  const edges: Record<WorkspaceEdge, WorkspacePanel[]> = {
    left: [],
    right: [],
    below: [],
  }
  const center = layout.columns.findIndex((column) =>
    column.panelIds.includes(centerId),
  )
  layout.columns.forEach((column, index) => {
    const edge = index === center ? 'below' : index < center ? 'left' : 'right'
    for (const id of column.panelIds) {
      const panel = panels.get(id)
      if (panel?.edgeTab) edges[edge].push(panel)
    }
  })
  return edges
}
