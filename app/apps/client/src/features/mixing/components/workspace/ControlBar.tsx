import { useNavigate } from '@tanstack/react-router'
import { AudioLines } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AgentActivity } from './AgentActivity'
import { BarIconButton } from './BarIconButton'
import { EditLayoutButton } from './EditLayoutButton'
import { PaneToggles } from './PaneToggles'
import { SafetyBadge } from './SafetyBadge'
import { UndoRedoButtons } from './UndoRedoButtons'
import { ViewSwitcher } from './ViewSwitcher'
import type { PaneLayout } from '../../hooks/usePaneLayout'
import type { useUndoRedo } from '../../hooks/useUndoRedo'
import { MixerPicker } from '../../mixers/components/MixerPicker'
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
  /** The views, where no sidebar lists them (a phone, a page's own window). */
  showViews: boolean
}

/** The top row, always in view: the mixer picker, the views (where the sidebar doesn't list them), safety, agent activity, Monitor audio, the panes and Edit layout (wide), undo and redo. */
export function ControlBar({
  view,
  onView,
  layout,
  onTogglePane,
  onOpenSetup,
  history,
  isWide,
  showViews,
}: ControlBarProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  return (
    <div
      data-testid="mixing-control-bar"
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1"
    >
      <MixerPicker onOpenSetup={() => onOpenSetup('devices')} />
      {showViews && <ViewSwitcher value={view} onChange={onView} />}
      <div className="flex grow items-center justify-end gap-1">
        <AgentActivity onOpen={() => onTogglePane('agent', true)} />
        <SafetyBadge onOpenSetup={() => onOpenSetup('safety')} />
        <BarIconButton
          label={t('monitor.open')}
          onClick={() => void navigate({ to: '/mixing/monitor' })}
          testId="mixing-open-monitor"
        >
          <AudioLines
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-4 w-4"
          />
        </BarIconButton>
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
