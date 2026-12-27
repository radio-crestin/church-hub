import { useSearch } from '@tanstack/react-router'
import { type ReactNode, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Workspace,
  type WorkspaceColumn,
  type WorkspaceLayout,
  type WorkspacePanel,
} from '~/features/workspace'
import { useIsPhone } from '~/hooks/useIsPhone'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { PagePermissionGuard } from '~/ui/PagePermissionGuard'
import { Page } from '~/ui/page'
import { useSidebarShown } from '~/ui/sidebar/use-sidebar-shown'
import { AgentPane } from './agent/AgentPane'
import { BrowserPane } from './browser/BrowserPane'
import { ChangesActions } from './changes/ChangesActions'
import { ChangesPane } from './changes/ChangesPane'
import { DetailPane } from './detail/DetailPane'
import { StripMemoryButton } from './detail/StripMemoryButton'
import { StripNotesButton } from './detail/StripNotesButton'
import { MixerView } from './mixer/MixerView'
import { StreamView } from './places/StreamView'
import { ServiceView } from './service/ServiceView'
import { SetupView } from './setup/SetupView'
import { ControlBar } from './workspace/ControlBar'
import { ControlBarSlotContext } from './workspace/controlBarSlotContext'
import { InfoLine } from './workspace/InfoLine'
import { MixingPhoneHeader } from './workspace/MixingPhoneHeader'
import { useWorkspaceShortcuts } from './workspace/useWorkspaceShortcuts'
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
import { useTimelineWatch } from '../hooks/useTimelineWatch'
import { useUndoRedo } from '../hooks/useUndoRedo'
import { EffectsBrowser } from '../hostfx/components/EffectsBrowser'
import { RecordingsView } from '../recordings/components/RecordingsView'
import { RoomsView } from '../rooms/components/RoomsView'
import { RoutingFxView } from '../routing-fx/components/RoutingFxView'
import { TerminalsView } from '../terminals/components/TerminalsView'
import type {
  LayerRef,
  MixingPane,
  MixingView,
  SetupSection,
  StreamPlace,
} from '../types'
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
  /** A place of the view opened full width: Stream's broadcast mix. */
  place: StreamPlace | undefined
  /** The recording open in Recordings. */
  recording: string | undefined
  onNavigate: (
    view: MixingView,
    options?: {
      layer?: LayerRef
      section?: SetupSection
      place?: StreamPlace
      recording?: string
    },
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
    { id: 'col-side', panelIds: ['changes', 'agent'] },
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
 * Mixing: one workspace (docs/design/mixing.md). The control bar on top; the
 * view and the browser, Detail, Changes and agent panes as a Workspace, which
 * the operator rearranges and resizes like the Bible's and the songs' (Edit
 * layout), each pane shown or hidden per view; the info line at the bottom.
 * On a phone the view and the panes are tabs.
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
  place,
  recording,
  onNavigate,
  isWide,
}: MixingPageProps & { isWide: boolean }) {
  const { t } = useTranslation('mixing')
  // The sidebar lists the views beside the page; without it, the control bar does.
  const showViews = !useSidebarShown()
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
  const isPhone = useIsPhone()
  const { part } = useSearch({ from: '/mixing/' })
  // An open section of Setup or Routing & FX is a page inside this one: on a
  // phone the top bar is its own, with the way back.
  const sectionHasHeader =
    tab === 'view' &&
    ((view === 'settings' && !!section) || (view === 'console' && !!part))
  const history = useUndoRedo(true)
  // The control bar's places for the view's own controls (ControlBarPortal)
  const [barTabs, setBarTabs] = useState<HTMLElement | null>(null)
  const [barTools, setBarTools] = useState<HTMLElement | null>(null)
  const barSlots = useMemo(
    () => ({ tabs: barTabs, tools: barTools }),
    [barTabs, barTools],
  )
  const { mix, isConnected, canControl } = useMixingConsole()
  const { selected, selectedKey, select } = useMixSelection()
  useMixingSubscription()
  // With Changes hidden too: undo needs what was moved on the console itself.
  useTimelineWatch()
  const selectedName = selected ? targetLabel(selected, mix, t) : ''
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
    {
      actions,
      defaultSize,
    }: { actions?: ReactNode; defaultSize?: string } = {},
  ): WorkspacePanel => ({
    id,
    title,
    defaultSize,
    available: open[id],
    render: () => (
      <WorkspacePane
        pane={id}
        title={title}
        // On a phone the tabs leave it, and the bar hides it.
        onClose={isWide ? () => toggle(id, false) : undefined}
        actions={actions}
      >
        {body}
      </WorkspacePane>
    ),
  })

  const panels: WorkspacePanel[] = [
    {
      id: 'view',
      title: t(`sidebar:mixingViews.${view}`),
      render: () => (
        <div
          id="mixing-view-panel"
          {...(showViews
            ? { role: 'tabpanel', 'aria-labelledby': `mixing-view-${view}` }
            : {
                role: 'region',
                'aria-label': t(`sidebar:mixingViews.${view}`),
              })}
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
          {view === 'console' && <RoutingFxView />}
          {view === 'recordings' && (
            <RecordingsView
              selectedId={recording}
              onSelect={(id) => onNavigate('recordings', { recording: id })}
            />
          )}
          {view === 'rooms' && <RoomsView />}
          {view === 'stream' && (
            <StreamView
              place={place}
              onPlace={(next) => onNavigate('stream', { place: next })}
              onBrowse={() => toggle('browser', true)}
            />
          )}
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
      view === 'stream' ? (
        <EffectsBrowser />
      ) : (
        <BrowserPane open={layer ?? null} onOpen={openLayer} />
      ),
    ),
    pane(
      'detail',
      selected
        ? t('panes.detailOf', { name: selectedName })
        : t('panes.detail'),
      <DetailPane target={selected} disabled={!isConnected || !canControl} />,
      {
        actions: selected && selectedKey && (
          <>
            <StripNotesButton stripKey={selectedKey} name={selectedName} />
            <StripMemoryButton name={selectedName} />
          </>
        ),
        defaultSize: DETAIL_HEIGHT,
      },
    ),
    pane('changes', t('panes.changes'), <ChangesPane />, {
      actions: <ChangesActions />,
    }),
    pane('agent', t('panes.agent'), <AgentPane />),
  ]
  return (
    <ControlBarSlotContext.Provider value={barSlots}>
      <Page testId="mixing-page">
        {!isPhone ? (
          <h1 className="sr-only">{t('title')}</h1>
        ) : (
          !sectionHasHeader && (
            <MixingPhoneHeader
              view={view}
              layout={layout}
              onTogglePane={toggle}
              onAddMixer={() => openSetup()}
              history={history}
            />
          )
        )}
        <ControlBar
          view={view}
          onView={onView}
          layout={layout}
          onTogglePane={toggle}
          onOpenSetup={openSetup}
          history={history}
          isWide={isWide}
          showViews={showViews}
          tabsRef={setBarTabs}
          toolsRef={setBarTools}
        />
        <MapBar isConnected={isConnected} canControl={canControl} />
        {/* Never shorter than the strips (tall ones need more) and the open Detail pane: a short window scrolls instead. */}
        <div
          className={`flex min-h-0 flex-1 flex-col ${
            layout.detail
              ? 'lg:min-h-[calc(31.75rem+22rem)] lg:has-[[data-strip-size=tall]]:min-h-[calc(43.75rem+22rem)]'
              : 'lg:min-h-[31rem] lg:has-[[data-strip-size=tall]]:min-h-[43rem]'
          }`}
        >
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
            className="min-h-0 flex-1"
          />
        </div>
        {infoLine && <InfoLine />}
      </Page>
    </ControlBarSlotContext.Provider>
  )
}
