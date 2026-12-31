import type { WorkspaceLayout, WorkspacePanel } from '../types'

/**
 * The sections the bar has, in groups: a page's rightmost column first, the
 * one beside the bar, each in the order the page ships it. Not the operator's
 * own arrangement, so a button never moves when a panel does.
 */
export function sectionsInBarOrder(
  defaultLayout: WorkspaceLayout,
  panels: WorkspacePanel[],
): WorkspacePanel[][] {
  return defaultLayout.columns
    .map(({ panelIds }) =>
      panelIds.flatMap(
        (id) => panels.find((panel) => panel.id === id && panel.section) ?? [],
      ),
    )
    .filter((group) => group.length > 0)
    .reverse()
}
