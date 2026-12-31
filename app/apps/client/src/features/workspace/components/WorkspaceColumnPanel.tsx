import { Panel } from 'react-resizable-panels'

import { WorkspacePanelFrame } from './WorkspacePanelFrame'
import type { WorkspacePanel } from '../types'

interface WorkspaceColumnPanelProps {
  panel: WorkspacePanel
  columnId: string
  /** Pixels the row needs while open. */
  openMinHeight: number
  draggingPanelId: string | null
  /** `true` while the page is in layout-editing mode. */
  editing: boolean
}

/**
 * One resizable row of a column. A section's divider stops at the height it
 * needs: the bar is what hides it. Any other panel (the verses, the control
 * panel, the stage) is hidden by dragging its divider all the way home.
 */
export function WorkspaceColumnPanel({
  panel,
  columnId,
  openMinHeight,
  draggingPanelId,
  editing,
}: WorkspaceColumnPanelProps) {
  return (
    <Panel
      id={panel.id}
      className="min-h-0 min-w-0"
      collapsible={!panel.section}
      minSize={panel.section ? openMinHeight : (panel.minSize ?? '10%')}
      defaultSize={panel.defaultSize}
    >
      <WorkspacePanelFrame
        panel={panel}
        columnId={columnId}
        draggingPanelId={draggingPanelId}
        editing={editing}
      />
    </Panel>
  )
}
