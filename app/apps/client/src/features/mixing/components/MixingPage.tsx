import { Radio, Ruler } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { Page } from '~/ui/page'
import { AgentPane } from './agent/AgentPane'
import { BrowserPane } from './browser/BrowserPane'
import { DetailPane } from './detail/DetailPane'
import { MixerView } from './mixer/MixerView'
import { ServiceView } from './service/ServiceView'
import { SetupView } from './setup/SetupView'
import { TimelineView } from './timeline/TimelineView'
import { ControlBar } from './workspace/ControlBar'
import { InfoLine } from './workspace/InfoLine'
import { LaterView } from './workspace/LaterView'
import { useWorkspaceShortcuts } from './workspace/useWorkspaceShortcuts'
import { WorkspacePane } from './workspace/WorkspacePane'
import { InfoLineProvider } from '../hooks/useInfoLine'
import { MixComparisonProvider } from '../hooks/useMixComparison'
import { useMixingConsole } from '../hooks/useMixingConsole'
import { useMixingSubscription } from '../hooks/useMixingSubscription'
import { MixSelectionProvider, useMixSelection } from '../hooks/useMixSelection'
import { usePaneLayout } from '../hooks/usePaneLayout'
import { useUndoRedo } from '../hooks/useUndoRedo'
import type { LayerRef, MixingView } from '../types'
import { allStrips } from '../utils/allStrips'
import { mixTargetKey } from '../utils/mixValueKey'
import { stripTarget } from '../utils/stripTarget'
import { targetLabel } from '../utils/targetLabel'

interface MixingPageProps {
  view: MixingView
  /** The mix opened from the browser, shown in the Service view. */
  layer: LayerRef | undefined
  onNavigate: (view: MixingView, layer?: LayerRef) => void
}

/**
 * Mixing: one workspace (docs/design/mixing.md). The control bar on top, the
 * view, and the browser, Detail and agent panes around it, each remembered
 * per view; the info line at the bottom.
 */
export function MixingPage(props: MixingPageProps) {
  return (
    <PagePermissionGuard permission="mixing.view">
      <InfoLineProvider>
        <MixSelectionProvider>
          <MixComparisonProvider>
            <MixingWorkspace {...props} />
          </MixComparisonProvider>
        </MixSelectionProvider>
      </InfoLineProvider>
    </PagePermissionGuard>
  )
}

function MixingWorkspace({ view, layer, onNavigate }: MixingPageProps) {
  const { t } = useTranslation('mixing')
  const isWide = useMediaQuery('(min-width: 1024px)')
  const { layout, toggle } = usePaneLayout(view, isWide)
  const [infoLine, setInfoLine] = usePersistedBoolean('mixing-info-line', true)
  const history = useUndoRedo(true)
  const { mix, isConnected, canControl } = useMixingConsole()
  const { selected, selectedKey, select } = useMixSelection()
  useMixingSubscription()
  const openSetup = () => onNavigate('setup')
  const onView = useCallback(
    (next: MixingView) => onNavigate(next),
    [onNavigate],
  )

  const moveSelection = useCallback(
    (step: number) => {
      if (!mix) return
      const strips = allStrips(mix)
      const index = strips.findIndex(
        (strip) => mixTargetKey(stripTarget(strip)) === selectedKey,
      )
      const next =
        strips[Math.min(strips.length - 1, Math.max(0, index + step))]
      if (next) select(stripTarget(next))
    },
    [mix, selectedKey, select],
  )

  useWorkspaceShortcuts({
    view,
    onView,
    onTogglePane: toggle,
    onUndo: canControl ? history.runUndo : undefined,
    onRedo: canControl ? history.runRedo : undefined,
    onMoveSelection: moveSelection,
  })

  const openLayer = (next: LayerRef | undefined) => onNavigate('service', next)

  return (
    <Page testId="mixing-page">
      <h1 className="sr-only">{t('title')}</h1>
      <ControlBar
        view={view}
        onView={onView}
        layout={layout}
        onTogglePane={toggle}
        infoLine={infoLine}
        onToggleInfoLine={() => setInfoLine(!infoLine)}
        history={history}
      />
      {/* Never shorter than the strips (tall ones need more) and the open Detail pane: a short window scrolls instead. */}
      <div
        className={`flex min-h-0 flex-1 gap-3 ${
          layout.detail
            ? 'lg:min-h-[calc(31.75rem+min(22rem,40vh))] lg:has-[[data-strip-size=tall]]:min-h-[calc(43.75rem+min(22rem,40vh))]'
            : 'lg:min-h-[31rem] lg:has-[[data-strip-size=tall]]:min-h-[43rem]'
        }`}
      >
        {layout.browser && (
          <WorkspacePane
            pane="browser"
            title={t('panes.browser')}
            onClose={() => toggle('browser', false)}
          >
            <BrowserPane
              open={layer ?? null}
              onOpen={openLayer}
              onShowComparison={() => onNavigate('timeline')}
            />
          </WorkspacePane>
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          <div
            id="mixing-view-panel"
            role="tabpanel"
            aria-labelledby={`mixing-view-${view}`}
            data-testid={`mixing-view-panel-${view}`}
            className="flex min-h-0 min-w-0 flex-1 flex-col gap-3"
          >
            {view === 'service' && (
              <ServiceView
                layer={layer}
                onOpenLayer={openLayer}
                onOpenSetup={openSetup}
              />
            )}
            {view === 'mixer' && <MixerView onOpenSetup={openSetup} />}
            {view === 'timeline' && <TimelineView />}
            {view === 'room' && (
              <LaterView
                icon={Ruler}
                title={t('views.later.room.title')}
                hint={t('views.later.room.hint')}
                testId="mixing-room-empty"
              />
            )}
            {view === 'stream' && (
              <LaterView
                icon={Radio}
                title={t('views.later.stream.title')}
                hint={t('views.later.stream.hint')}
                testId="mixing-stream-empty"
              />
            )}
            {view === 'setup' && (
              <SetupView onShowComparison={() => onNavigate('timeline')} />
            )}
          </div>
          {layout.detail && (
            <WorkspacePane
              pane="detail"
              title={
                selected
                  ? t('panes.detailOf', {
                      name: targetLabel(selected, mix, t),
                    })
                  : t('panes.detail')
              }
              onClose={() => toggle('detail', false)}
            >
              <DetailPane
                target={selected}
                disabled={!isConnected || !canControl}
              />
            </WorkspacePane>
          )}
        </div>
        {layout.agent && (
          <WorkspacePane
            pane="agent"
            title={t('panes.agent')}
            onClose={() => toggle('agent', false)}
          >
            <AgentPane />
          </WorkspacePane>
        )}
      </div>
      {infoLine && <InfoLine />}
    </Page>
  )
}
