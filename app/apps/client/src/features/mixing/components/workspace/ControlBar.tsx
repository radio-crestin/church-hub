import { useNavigate } from '@tanstack/react-router'
import { AudioLines } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AgentActivity } from './AgentActivity'
import { BarIconButton } from './BarIconButton'
import { BarSectionToggles } from './BarSectionToggles'
import { EditLayoutButton } from './EditLayoutButton'
import { PaneToggles } from './PaneToggles'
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
  /** A wide screen: the panes are laid out with Edit layout; narrower, they are tabs. */
  isWide: boolean
  /** The views, where no sidebar lists them (a phone, a page's own window). */
  showViews: boolean
  /** Where the view shown puts its own tabs and tools (ControlBarPortal). */
  tabsRef: (slot: HTMLElement | null) => void
  toolsRef: (slot: HTMLElement | null) => void
}

/** The top row, always in view: the mixer picker, the views (where the sidebar doesn't list them), the view's own tabs and tools, agent activity, Monitor audio, what to show or hide, Edit layout (wide), undo and redo. */
export function ControlBar({
  view,
  onView,
  layout,
  onTogglePane,
  onOpenSetup,
  history,
  isWide,
  showViews,
  tabsRef,
  toolsRef,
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
      <div
        ref={tabsRef}
        data-testid="mixing-control-bar-tabs"
        className="peer/tabs flex min-w-60 flex-1 items-center gap-1 empty:hidden max-md:order-last max-md:basis-full"
      />
      {/* On a phone its parts wrap with the rest of the bar: undo beside the mixer, then the view's tools, then the toggles; the tabs' row comes last. */}
      <div className="flex grow flex-wrap items-center justify-end gap-1 max-md:contents md:peer-not-empty/tabs:grow-0">
        <div
          ref={toolsRef}
          data-testid="mixing-control-bar-tools"
          className="peer flex flex-wrap items-center gap-x-3 gap-y-1 empty:hidden max-md:w-full"
        />
        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-line peer-empty:hidden max-md:hidden"
        />
        <AgentActivity onOpen={() => onTogglePane('agent', true)} />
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
        <div
          role="group"
          aria-label={t('bar.sections')}
          data-testid="mixing-section-toggles"
          className="flex shrink-0 items-center gap-0.5"
        >
          {view === 'mixer' && <BarSectionToggles />}
          <PaneToggles layout={layout} onToggle={onTogglePane} />
        </div>
        {isWide && <EditLayoutButton />}
        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-line max-md:hidden"
        />
        <UndoRedoButtons history={history} />
      </div>
    </div>
  )
}
