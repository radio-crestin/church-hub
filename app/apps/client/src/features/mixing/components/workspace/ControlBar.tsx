import { useNavigate } from '@tanstack/react-router'
import { AudioLines, Cog } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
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
import type { MixingPane, MixingView } from '../../types'

interface ControlBarProps {
  view: MixingView
  onView: (view: MixingView) => void
  layout: PaneLayout
  onTogglePane: (pane: MixingPane, open?: boolean) => void
  history: ReturnType<typeof useUndoRedo>
  /** A wide screen: the panes are laid out with Edit layout; narrower, they are tabs. */
  isWide: boolean
  /** The views, where no sidebar lists them (a phone, a page's own window). */
  showViews: boolean
  /** Where the view shown puts its own tabs and tools (ControlBarPortal). */
  tabsRef: (slot: HTMLElement | null) => void
  toolsRef: (slot: HTMLElement | null) => void
}

/** Over the panes, always in view: the mixer picker, the views (where the sidebar doesn't list them), the view's own tabs and tools, agent activity, Monitor audio, what to show or hide, Edit layout (wide), undo and redo. On a phone only the views and the view's own tabs and tools: the page's top bar has the rest (MixingPhoneHeader). */
export function ControlBar({
  view,
  onView,
  layout,
  onTogglePane,
  history,
  isWide,
  showViews,
  tabsRef,
  toolsRef,
}: ControlBarProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  return (
    <div
      data-testid="mixing-control-bar"
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel p-1"
    >
      {!isPhone && <MixerPicker />}
      {showViews && <ViewSwitcher value={view} onChange={onView} />}
      <div
        ref={tabsRef}
        data-testid="mixing-control-bar-tabs"
        className="peer/tabs flex min-w-60 flex-1 items-center gap-1 empty:hidden max-md:order-last max-md:basis-full"
      />
      {/* On a phone the view's tools wrap under the views; the tabs' row comes last. */}
      <div className="flex grow flex-wrap items-center justify-end gap-1 max-md:contents md:peer-not-empty/tabs:grow-0">
        <div
          ref={toolsRef}
          data-testid="mixing-control-bar-tools"
          className="peer flex flex-wrap items-center gap-x-3 gap-y-1 empty:hidden max-md:w-full"
        />
        {!isPhone && (
          <>
            <span
              aria-hidden="true"
              className="mx-1 h-5 w-px bg-line peer-empty:hidden"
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
            {/* The sidebar lists it under the views. */}
            {showViews && (
              <BarIconButton
                label={t('settings.open')}
                onClick={() => void navigate({ to: '/settings/mixing' })}
                testId="mixing-open-settings"
              >
                <Cog aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
              </BarIconButton>
            )}
            <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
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
            <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
            <UndoRedoButtons history={history} />
          </>
        )}
      </div>
    </div>
  )
}
