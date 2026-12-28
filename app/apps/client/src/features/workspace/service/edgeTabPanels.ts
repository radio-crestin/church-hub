import type { WorkspaceLayout, WorkspacePanel } from '../types'

/** The closed panels with a tab on the workspace's right edge. */
export interface EdgeTabPanels {
  /** From the top: the panels beside the center one, in their arrangement's order. */
  top: WorkspacePanel[]
  /** At the foot: the panels that sit under the center one. Never under the panels: they keep the whole height. */
  foot: WorkspacePanel[]
}

/** The panels with an `edgeTab`, by where they sit in the arrangement around `centerId`, the panel that is always open. */
export function edgeTabPanels(
  layout: WorkspaceLayout,
  panels: ReadonlyMap<string, WorkspacePanel>,
  centerId: string,
): EdgeTabPanels {
  const edge: EdgeTabPanels = { top: [], foot: [] }
  for (const { panelIds } of layout.columns) {
    const place = panelIds.includes(centerId) ? edge.foot : edge.top
    for (const id of panelIds) {
      const panel = panels.get(id)
      if (panel?.edgeTab) place.push(panel)
    }
  }
  return edge
}
