import { type ReactNode, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Workspace,
  type WorkspaceColumn,
  type WorkspaceLayout,
  type WorkspacePanel,
} from '~/features/workspace'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { Page } from '~/ui/page'
import { AgentPane } from './agent/AgentPane'
import { BrowserPane } from './browser/BrowserPane'
import { ChangesPane } from './changes/ChangesPane'
import { DetailPane } from './detail/DetailPane'
import { MixerView } from './mixer/MixerView'
import { StreamView } from './places/StreamView'
import { ServiceView } from './service/ServiceView'
import { SetupView } from './setup/SetupView'
import { ControlBar } from './workspace/ControlBar'
import { EditLayoutButton } from './workspace/EditLayoutButton'
import { InfoLine } from './workspace/InfoLine'
import { PaneToggles } from './workspace/PaneToggles'
import { StripeDivider } from './workspace/StripeDivider'
import { ToolStripe } from './workspace/ToolStripe'
import { useStripeAttention } from './workspace/useStripeAttention'
import { useWorkspaceShortcuts } from './workspace/useWorkspaceShortcuts'
import { ViewSwitcher } from './workspace/ViewSwitcher'
import { WorkspacePane } from './workspace/WorkspacePane'
import { MapBar } from '../agents/components/map/MapBar'
import { InfoLineProvider } from '../hooks/useInfoLine'
import { MixComparisonProvider } from '../hooks/useMixComparison'
import { useMixingConsole } from '../hooks/useMixingConsole'
import { MixingPanesProvider, useMixingPanes } from '../hooks/useMixingPanes'
import { useMixingSubscription } from '../hooks/useMixingSubscription'
import { MixSelectionProvider, useMixSelection } from '../hooks/useMixSelection'
import type { PaneTab } from '../hooks/usePaneLayout'
import { usePersistedStore } from '../hooks/usePersistedStore'
import { useUndoRedo } from '../hooks/useUndoRedo'
import { RecordingsPane } from '../recordings/components/RecordingsPane'
import { RecordingsView } from '../recordings/components/RecordingsView'
import { TerminalsView } from '../terminals/components/TerminalsView'
import type { LayerRef, MixingPane, MixingView, SetupSection } from '../types'
import { allStrips } from '../utils/allStrips'
import { infoLineSetting } from '../utils/mixingSettings'
import { mixTargetKey } from '../utils/mixValueKey'
import { stripTarget } from '../utils/stripTarget'
import { targetLabel } from '../utils/targetLabel'

interface MixingPageProps {
  view: MixingView
  /** The mix opened from the browser, shown in the Service view. */
  layer: LayerRef | undefined
  /** Setup's open section. */
  section: SetupSection | undefined
  onNavigate: (
    view: MixingView,
    options?: { layer?: LayerRef; section?: SetupSection },
  ) => void
}

const WIDE = '(min-width: 1024px)'

/**
 * Where the panes sit until the operator moves them (Edit layout): the
 * browser on the left, the view with Detail under it, Changes and the agent
 * on the right.
 */
const MIXING_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-browser', panelIds: ['browser'] },
    { id: 'col-view', panelIds: ['view', 'detail'] },
    { id: 'col-side', panelIds: ['changes', 'agent', 'recordings'] },
  ],
}

/** Detail opens this tall under the view; the page's minimum height below counts it. */
const DETAIL_HEIGHT = '22rem'

/** Each panel's share of the width: a column takes its widest panel's. */
const PANEL_SHARES: Record<string, number> = {
  browser: 18,
  view: 52,
  detail: 52,
  changes: 30,
  agent: 30,
  recordings: 30,
}

/**
 * The columns' widths as they are arranged now, with the panes open now: a
 * closed browser gives its share to the others, and Changes moved into the
 * view's column adds none.
 */
function columnSizes(columns: WorkspaceColumn[]): string[] {
  const shares = columns.map((column) =>
    Math.max(...column.panelIds.map((id) => PANEL_SHARES[id] ?? 30)),
  )
  const total = shares.reduce((sum, share) => sum + share, 0)
  return shares.map((share) => `${(share / total) * 100}%`)
}

/**
 * Mixing: one workspace (docs/design/mixing.md). The control bar on top with
 * what a Sunday uses; the view and the browser, Detail, Changes, agent and
 * Recordings panes as a Workspace, which the operator rearranges and resizes
 * like the Bible's and the songs' (Edit layout), each pane shown or hidden
 * per view; stripes of icons on both sides open the views and the panes, as
 * in IntelliJ; the info line at the bottom. On a phone the view and the
 * panes are tabs.
 */
export function MixingPage(props: MixingPageProps) {
  const isWide = useMediaQuery(WIDE)
  return (
    <PagePermissionGuard permission="mixing.view">
      <InfoLineProvider>
        <MixSelectionProvider>
          <MixComparisonProvider>
            <MixingPanesProvider view={props.view} isWide={isWide}>
              <MixingWorkspace {...props} isWide={isWide} />
            </MixingPanesProvider>
          </MixComparisonProvider>
        </MixSelectionProvider>
      </InfoLineProvider>
    </PagePermissionGuard>
  )
}

function MixingWorkspace({
  view,
  layer,
  section,
  onNavigate,
  isWide,
}: MixingPageProps & { isWide: boolean }) {
  const { t } = useTranslation('mixing')
  const {
    layout,
    open,
    toggle,
    tab,
    setTab,
    onHiddenPanelsChange,
    workspaceRef,
  } = useMixingPanes()
  const [infoLine] = usePersistedStore(infoLineSetting)
  const history = useUndoRedo(true)
  const attention = useStripeAttention(view, layout)
  const { mix, isConnected, canControl } = useMixingConsole()
  const { selected, selectedKey, select } = useMixSelection()
  useMixingSubscription()
  const openSetup = (next: SetupSection = 'devices') =>
    onNavigate('settings', { section: next })
  const onView = useCallback(
    (next: MixingView) => {
      // On a phone, picking a view shows it, not the pane tab open before.
      setTab('view')
      onNavigate(next)
    },
    [onNavigate, setTab],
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

  const openLayer = (next: LayerRef | undefined) =>
    onNavigate('service', { layer: next })

  const pane = (
    id: MixingPane,
    title: string,
    body: ReactNode,
    defaultSize?: string,
  ): WorkspacePanel => ({
    id,
    title,
    defaultSize,
    // Wide, a pane shows when it is open in this view; on a phone every
    // pane is a tab.
    available: !isWide || open[id],
    render: () => (
      <WorkspacePane
        pane={id}
        title={title}
        onClose={isWide ? () => toggle(id, false) : undefined}
      >
        {body}
      </WorkspacePane>
    ),
  })

  const panels: WorkspacePanel[] = [
    {
      id: 'view',
      title: t(`views.${view}`),
      render: () => (
        <div
          id="mixing-view-panel"
          role="tabpanel"
          aria-labelledby={`mixing-view-${view}`}
          data-testid={`mixing-view-panel-${view}`}
          className="flex h-full min-h-0 min-w-0 flex-col gap-3"
        >
          {view === 'service' && (
            <ServiceView
              layer={layer}
              onOpenLayer={openLayer}
              onOpenSetup={openSetup}
            />
          )}
          {view === 'mixer' && <MixerView onOpenSetup={() => openSetup()} />}
          {view === 'recordings' && <RecordingsView />}
          {view === 'stream' && <StreamView />}
          {view === 'settings' && <SetupView section={section} />}
          {view === 'agents' && (
            <TerminalsView onOpenChanges={() => toggle('changes', true)} />
          )}
        </div>
      ),
    },
    pane(
      'browser',
      t('panes.browser'),
      <BrowserPane open={layer ?? null} onOpen={openLayer} />,
    ),
    pane(
      'detail',
      selected
        ? t('panes.detailOf', { name: targetLabel(selected, mix, t) })
        : t('panes.detail'),
      <DetailPane target={selected} disabled={!isConnected || !canControl} />,
      DETAIL_HEIGHT,
    ),
    pane('changes', t('panes.changes'), <ChangesPane />),
    pane('agent', t('panes.agent'), <AgentPane />),
    pane(
      'recordings',
      t('panes.recordings'),
      <RecordingsPane onOpenAll={() => onView('recordings')} />,
    ),
  ]
  return (
    <Page testId="mixing-page">
      <h1 className="sr-only">{t('title')}</h1>
      <ControlBar
        view={view}
        onView={onView}
        onTogglePane={toggle}
        onOpenSetup={openSetup}
        history={history}
        isWide={isWide}
        attention={attention.views}
      />
      <MapBar isConnected={isConnected} canControl={canControl} />
      {/* Never shorter than the strips (tall ones need more) and the open Detail pane: a short window scrolls instead. */}
      <div
        className={`flex min-h-0 flex-1 gap-3 ${
          layout.detail
            ? 'lg:min-h-[calc(31.75rem+22rem)] lg:has-[[data-strip-size=tall]]:min-h-[calc(43.75rem+22rem)]'
            : 'lg:min-h-[31rem] lg:has-[[data-strip-size=tall]]:min-h-[43rem]'
        }`}
      >
        {isWide && (
          <ToolStripe side="left" label={t('stripes.left')}>
            <ViewSwitcher
              value={view}
              onChange={onView}
              attention={attention.views}
              vertical
            />
            <StripeDivider />
            <PaneToggles
              panes={['browser', 'detail']}
              layout={layout}
              onToggle={toggle}
              tooltipPosition="right"
            />
          </ToolStripe>
        )}
        <Workspace
          id="mixing"
          panels={panels}
          defaultLayout={MIXING_LAYOUT}
          defaultColumnSizes={columnSizes}
          stacked={!isWide}
          stackedAsTabs
          activeTab={tab}
          onActiveTabChange={(id) => setTab(id as PaneTab)}
          onHiddenPanelsChange={onHiddenPanelsChange}
          controlRef={workspaceRef}
          className="min-h-0 min-w-0 flex-1"
        />
        {isWide && (
          <ToolStripe side="right" label={t('stripes.right')}>
            <PaneToggles
              panes={['agent', 'changes', 'recordings']}
              layout={layout}
              onToggle={toggle}
              tooltipPosition="left"
              attention={attention.panes}
            />
            <div className="mt-auto">
              <EditLayoutButton tooltipPosition="left" />
            </div>
          </ToolStripe>
        )}
      </div>
      {infoLine && <InfoLine />}
    </Page>
  )
}
