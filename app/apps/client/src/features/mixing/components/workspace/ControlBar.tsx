import { AgentActivity } from './AgentActivity'
import { ConsoleBadge } from './ConsoleBadge'
import { PaneToggles } from './PaneToggles'
import { SafetyBadge } from './SafetyBadge'
import { UndoRedoButtons } from './UndoRedoButtons'
import { ViewSwitcher } from './ViewSwitcher'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import type { useUndoRedo } from '../../hooks/useUndoRedo'
import type { MixingPane, MixingView } from '../../types'

interface ControlBarProps {
  view: MixingView
  onView: (view: MixingView) => void
  layout: PaneLayout
  onTogglePane: (pane: MixingPane, open?: boolean) => void
  infoLine: boolean
  onToggleInfoLine: () => void
  history: ReturnType<typeof useUndoRedo>
}

/** The top row, always in view: the console, the views, safety, agent activity, the panes, undo and redo. */
export function ControlBar({
  view,
  onView,
  layout,
  onTogglePane,
  infoLine,
  onToggleInfoLine,
  history,
}: ControlBarProps) {
  const openSetup = () => onView('setup')
  return (
    <div
      data-testid="mixing-control-bar"
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1"
    >
      <ConsoleBadge onOpenSetup={openSetup} />
      <ViewSwitcher value={view} onChange={onView} />
      <div className="flex min-w-0 flex-1 items-center justify-end gap-1">
        <AgentActivity onOpen={() => onTogglePane('agent', true)} />
        <SafetyBadge onOpenSetup={openSetup} />
        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-line max-md:hidden"
        />
        <PaneToggles
          layout={layout}
          onToggle={onTogglePane}
          infoLine={infoLine}
          onToggleInfoLine={onToggleInfoLine}
        />
        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-line max-md:hidden"
        />
        <UndoRedoButtons history={history} />
      </div>
    </div>
  )
}
