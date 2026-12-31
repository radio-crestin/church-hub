import { Fragment, useMemo } from 'react'
import { Group, useDefaultLayout } from 'react-resizable-panels'

import { WorkspaceColumnPanel } from './WorkspaceColumnPanel'
import { WorkspaceSeparator } from './WorkspaceSeparator'
import { sizesStorageKey } from '../service/workspaceStorage'
import type { WorkspaceColumn, WorkspacePanel } from '../types'

/**
 * Room an open row needs before the column would rather scroll than squeeze it,
 * unless its panel asks for more (`openMinHeight`). Enough for a header plus a
 * couple of list rows, so a panel that is nominally open never shrinks to
 * something an operator cannot read.
 */
const OPEN_ROW_MIN_PX = 140
/** Height of the `WorkspaceSeparator` gutter drawn between two rows. */
const SEPARATOR_PX = 8

const openMinHeight = (panel: WorkspacePanel) =>
  panel.openMinHeight ?? OPEN_ROW_MIN_PX

interface WorkspaceColumnViewProps {
  workspaceId: string
  column: WorkspaceColumn
  panelsById: Map<string, WorkspacePanel>
  draggingPanelId: string | null
  /** `true` while the page is in layout-editing mode. */
  editing: boolean
}

/**
 * One column of the workspace: its panels stacked top to bottom, each row
 * resizable against its neighbour. Row heights persist for each set of panels
 * the column shows, so a section shown again gets the height it had.
 *
 * The rows share the column as percentages, so on a short window three panels
 * would be squeezed until none of them showed anything. The group is given a
 * floor, the height its rows need, and the column scrolls past it instead.
 */
export function WorkspaceColumnView({
  workspaceId,
  column,
  panelsById,
  draggingPanelId,
  editing,
}: WorkspaceColumnViewProps) {
  const panels = column.panelIds
    .map((panelId) => panelsById.get(panelId))
    .filter((panel): panel is WorkspacePanel => panel !== undefined)

  const panelIds = useMemo(
    () => panels.map((panel) => panel.id),
    [column.panelIds.join('|')],
  )

  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id: sizesStorageKey(workspaceId, column.id),
    panelIds,
    storage: typeof window === 'undefined' ? undefined : window.localStorage,
  })

  const minGroupHeight = panels.reduce(
    (total, panel, index) =>
      total + openMinHeight(panel) + (index > 0 ? SEPARATOR_PX : 0),
    0,
  )

  return (
    <div
      data-testid={`workspace-column-${column.id}`}
      className="h-full min-h-0 min-w-0 overflow-y-auto overflow-x-hidden scrollbar-thin"
    >
      <Group
        id={`${workspaceId}-${column.id}`}
        orientation="vertical"
        className="h-full min-w-0"
        style={{ minHeight: minGroupHeight }}
        defaultLayout={defaultLayout}
        onLayoutChanged={onLayoutChanged}
      >
        {panels.map((panel, index) => (
          <Fragment key={panel.id}>
            {index > 0 ? <WorkspaceSeparator orientation="vertical" /> : null}
            <WorkspaceColumnPanel
              panel={panel}
              columnId={column.id}
              openMinHeight={openMinHeight(panel)}
              draggingPanelId={draggingPanelId}
              editing={editing}
            />
          </Fragment>
        ))}
      </Group>
    </div>
  )
}
