import { useNavigate } from '@tanstack/react-router'
import { AudioLines } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AgentActivity } from './AgentActivity'
import { BarIconButton } from './BarIconButton'
import { SafetyBadge } from './SafetyBadge'
import { UndoRedoButtons } from './UndoRedoButtons'
import { ViewSwitcher } from './ViewSwitcher'
import type { useUndoRedo } from '../../hooks/useUndoRedo'
import { MixerPicker } from '../../mixers/components/MixerPicker'
import type { MixingPane, MixingView, SetupSection } from '../../types'

interface ControlBarProps {
  view: MixingView
  onView: (view: MixingView) => void
  onTogglePane: (pane: MixingPane, open?: boolean) => void
  onOpenSetup: (section: SetupSection) => void
  history: ReturnType<typeof useUndoRedo>
  /** A wide screen: the views and panes are on the stripes; narrower, the views are a row here. */
  isWide: boolean
  /** Views where something waits for the person (the narrow row's dots). */
  attention: Partial<Record<MixingView, string>>
}

/**
 * The top row, always in view, with only what a Sunday uses: the mixer
 * picker, agent activity, safety, Monitor audio, undo and redo. The views
 * and panes are on the stripes beside the workspace; on a phone the views
 * are a row here.
 */
export function ControlBar({
  view,
  onView,
  onTogglePane,
  onOpenSetup,
  history,
  isWide,
  attention,
}: ControlBarProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  return (
    <div
      data-testid="mixing-control-bar"
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1"
    >
      <MixerPicker onOpenSetup={() => onOpenSetup('devices')} />
      {!isWide && (
        <ViewSwitcher value={view} onChange={onView} attention={attention} />
      )}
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
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
        <UndoRedoButtons history={history} />
      </div>
    </div>
  )
}
