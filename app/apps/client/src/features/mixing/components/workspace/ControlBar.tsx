import { AgentActivity } from './AgentActivity'
import { ConsoleBadge } from './ConsoleBadge'
import { EditLayoutButton } from './EditLayoutButton'
import { PaneToggles } from './PaneToggles'
import { SafetyBadge } from './SafetyBadge'
import { UndoRedoButtons } from './UndoRedoButtons'
import { ViewSwitcher } from './ViewSwitcher'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import type { useUndoRedo } from '../../hooks/useUndoRedo'
import type { MixingPane, MixingView, SetupSection } from '../../types'

interface ControlBarProps {
  view: MixingView
  onView: (view: MixingView) => void
  layout: PaneLayout
  onTogglePane: (pane: MixingPane, open?: boolean) => void
  onOpenSetup: (section: SetupSection) => void
  history: ReturnType<typeof useUndoRedo>
  /** A wide screen: the panes are toggled here and laid out with Edit layout; narrower, they are tabs. */
  isWide: boolean
}

/** The top row, always in view: the console, the views, safety, agent activity, the panes and Edit layout (wide), undo and redo. */
export function ControlBar({
  view,
  onView,
  layout,
  onTogglePane,
  onOpenSetup,
  history,
  isWide,
}: ControlBarProps) {
  return (
    <div
      data-testid="mixing-control-bar"
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1"
    >
      <ConsoleBadge onOpenSetup={() => onOpenSetup('devices')} />
      <ViewSwitcher value={view} onChange={onView} />
      <div className="flex grow items-center justify-end gap-1">
        <AgentActivity onOpen={() => onTogglePane('agent', true)} />
        <SafetyBadge onOpenSetup={() => onOpenSetup('safety')} />
        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-line max-md:hidden"
        />
        {isWide && (
          <>
            <PaneToggles layout={layout} onToggle={onTogglePane} />
            <EditLayoutButton />
            <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
          </>
        )}
        <UndoRedoButtons history={history} />
      </div>
    </div>
  )
}
