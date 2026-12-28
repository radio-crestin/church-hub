import { useSearch } from '@tanstack/react-router'
import { type ReactNode, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSlot } from '~/features/kept-pages/hooks/useSlot'
import {
  useUntouchedColumnMigration,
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
import { ChangesPane } from './changes/ChangesPane'
import { DetailPane } from './detail/DetailPane'
import { StripMemoryButton } from './detail/StripMemoryButton'
import { StripNotesButton } from './detail/StripNotesButton'
import { MixerView } from './mixer/MixerView'
import { MIXING_VIEW_ICONS } from './nav/mixingViewIcons'
import { StreamView } from './places/StreamView'
import { SetupView } from './setup/SetupView'
import { BarMark } from './workspace/BarMark'
import { PANE_ICONS } from './workspace/barIcons'
import { ControlBar } from './workspace/ControlBar'
import { ControlBarSlotContext } from './workspace/controlBarSlotContext'
import { MixingPhoneHeader } from './workspace/MixingPhoneHeader'
import { useWorkspaceShortcuts } from './workspace/useWorkspaceShortcuts'
import { WorkspacePane } from './workspace/WorkspacePane'
import { MapBar } from '../agents/components/map/MapBar'
import { BroadcastView } from '../broadcast/components/BroadcastView'
import { useAgentIsMixing } from '../hooks/useAgentIsMixing'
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
import { OpenMixerProvider, useOpenMixer } from '../mixers/hooks/useOpenMixer'
import { VirtualMixerContext } from '../mixers/virtual/context/VirtualMixerContext'
import type { VirtualMixerDialog } from '../mixers/virtual/types'
import { MonitorAudioModal } from '../monitor/components/MonitorAudioModal'
import { useMonitorModal } from '../monitor/hooks/useMonitorModal'
import { RecordingsView } from '../recordings/components/RecordingsView'
import { RoomsView } from '../rooms/components/RoomsView'
import { RoutingFxView } from '../routing-fx/components/RoutingFxView'
import { TerminalsView } from '../terminals/components/TerminalsView'
import { UnsentMessagesContext } from '../terminals/context/UnsentMessagesContext'
import { useUnsentMessages } from '../terminals/hooks/useUnsentMessages'
import type { MixingPane, MixingView, SetupSection } from '../types'
import { allStrips } from '../utils/allStrips'
import { mixerGroups } from '../utils/mixerGroups'
import { stripTabSetting } from '../utils/mixingSettings'
import { mixTargetKey } from '../utils/mixValueKey'
import { openStripTab, tabGroups } from '../utils/stripTabs'
import { stripTarget } from '../utils/stripTarget'
import { targetLabel } from '../utils/targetLabel'

interface MixingPageProps {
  view: MixingView
  /** Setup's open section. */
  section: SetupSection | undefined
  /** The virtual mixer the address names. */
  mixerId: string | undefined
  /** The recording open in Recordings. */
  recording: string | undefined
  onNavigate: (
    view: MixingView,
    options?: {
      section?: SetupSection
      mixerId?: string
      recording?: string
    },
  ) => void
}

const WIDE = '(min-width: 1024px)'

/**
 * Where the panes sit until the operator moves them (Edit layout): Detail
 * under the view; the browser, Changes and the agent on its right.
 */
const MIXING_LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-view', panelIds: ['view', 'detail'] },
    { id: 'col-side', panelIds: ['browser', 'changes', 'agent'] },
  ],
}

/** The browser's own column on the left, up to v0.1.119. */
const FORMER_BROWSER_COLUMN: WorkspaceColumn = {
  id: 'col-browser',
  panelIds: ['browser'],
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
 * The columns' widths as they are arranged now. A column keeps its width
 * whichever of its panes are open, and Changes moved into the view's column
 * adds none.
 */
function columnSizes(columns: WorkspaceColumn[]): string[] {
  const shares = columns.map((column) =>
    Math.max(...column.panelIds.map((id) => PANEL_SHARES[id] ?? 30)),
  )
  const total = shares.reduce((sum, share) => sum + share, 0)
  return shares.map((share) => `${(share / total) * 100}%`)
}

/** The panes the bar doesn't name: in Settings those that act on a strip, as there is none; on a virtual mixer Detail, its desk has its own. */
const NONE: ReadonlySet<MixingPane> = new Set()
const STRIP_PANES: ReadonlySet<MixingPane> = new Set(['browser', 'detail'])
const DETAIL_PANE: ReadonlySet<MixingPane> = new Set(['detail'])

/**
 * Mixing: one workspace (docs/design/mixing.md). The control bar on top; the
 * view and the browser, Detail, Changes and agent panes as a Workspace, which
 * the operator rearranges and resizes like the Bible's and the songs' (Edit
 * layout), each pane shown or hidden per view.
 * On a phone the view and the panes are tabs.
 */
export function MixingPage(props: MixingPageProps) {
  const isWide = useMediaQuery(WIDE)
  return (
    <PagePermissionGuard permission="mixing.view">
      <MixSelectionProvider>
        <MixComparisonProvider>
          <MixingPanesProvider view={props.view} isWide={isWide}>
            <OpenMixerProvider
              view={props.view}
              addressed={props.mixerId}
              onShow={(id) =>
                props.onNavigate('mixer', { mixerId: id ?? undefined })
              }
            >
              <MixingWorkspace {...props} isWide={isWide} />
            </OpenMixerProvider>
          </MixingPanesProvider>
        </MixComparisonProvider>
      </MixSelectionProvider>
    </PagePermissionGuard>
  )
}

function MixingWorkspace({
  view,
  section,
  recording,
  onNavigate,
  isWide,
}: MixingPageProps & { isWide: boolean }) {
  const { t } = useTranslation('mixing')
  useUntouchedColumnMigration('mixing', FORMER_BROWSER_COLUMN, 'view')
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
  const unsentMessages = useUnsentMessages()
  const isPhone = useIsPhone()
  const agentIsMixing = useAgentIsMixing()
  const { part } = useSearch({ from: '/mixing/' })
  // An open section of Setup or Routing & FX is a page inside this one: on a
  // phone the top bar is its own, with the way back.
  const sectionHasHeader =
    tab === 'view' &&
    ((view === 'settings' && !!section) || (view === 'console' && !!part))
  const history = useUndoRedo(true)
  const monitor = useMonitorModal()
  const { mixer: openMixer } = useOpenMixer()
  const showsVirtual = view === 'mixer' && openMixer?.kind === 'virtual'
  const showsDesk = view === 'mixer' && !showsVirtual
  const [virtualDialog, setVirtualDialog] = useState<{
    mixer: string
    dialog: VirtualMixerDialog
  } | null>(null)
  // It goes with its desk: another view, another mixer.
  if (
    virtualDialog &&
    virtualDialog.mixer !== (showsVirtual ? openMixer.id : null)
  ) {
    setVirtualDialog(null)
  }
  const onVirtualDialog = showsVirtual
    ? (dialog: VirtualMixerDialog | null) => {
        // On a phone another pane's tab may be open over the desk.
        if (dialog) setTab('view')
        setVirtualDialog(dialog && { mixer: openMixer.id, dialog })
      }
    : undefined
  const hiddenPanes =
    view === 'settings' ? STRIP_PANES : showsVirtual ? DETAIL_PANE : NONE
  // Copy and Paste act on the selected strip: where strips are chosen, or Detail shows one.
  const showsStrips = showsDesk || (isWide && layout.detail && !showsVirtual)
  // The control bar's places for the view's own controls (ControlBarPortal)
  const [barTabs, barTabsRef] = useSlot()
  const [barTools, barToolsRef] = useSlot()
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

  const [stripTab] = usePersistedStore(stripTabSetting)
  const moveSelection = useCallback(
    (step: number) => {
      if (!mix) return
      // On the console's desk, along the strips its tab shows.
      const groups = mixerGroups(mix)
      const shown = tabGroups(groups, openStripTab(groups, stripTab))
      const strips = showsDesk
        ? [...shown.flatMap((group) => group.strips), mix.main]
        : allStrips(mix)
      const index = strips.findIndex(
        (strip) => mixTargetKey(stripTarget(strip)) === selectedKey,
      )
      const next =
        strips[Math.min(strips.length - 1, Math.max(0, index + step))]
      if (next) select(stripTarget(next))
    },
    [mix, selectedKey, select, showsDesk, stripTab],
  )

  useWorkspaceShortcuts({
    onView,
    onTogglePane: toggle,
    onUndo: canControl ? history.runUndo : undefined,
    onRedo: canControl ? history.runRedo : undefined,
    onMoveSelection: moveSelection,
  })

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
    icon: PANE_ICONS[id],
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

  // Detail is a console strip's: the virtual mixer's desk has its own under it.
  const allPanels: WorkspacePanel[] = [
    {
      id: 'view',
      title: t(`sidebar:mixingViews.${view}`),
      icon: MIXING_VIEW_ICONS[view],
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
          {showsVirtual && onVirtualDialog && (
            <BroadcastView
              key={openMixer.id}
              dialog={virtualDialog?.dialog ?? null}
              onDialog={onVirtualDialog}
            />
          )}
          {showsDesk && <MixerView onOpenSetup={() => openSetup()} />}
          {view === 'console' && <RoutingFxView />}
          {view === 'recordings' && (
            <RecordingsView
              selectedId={recording}
              onSelect={(id) => onNavigate('recordings', { recording: id })}
            />
          )}
          {view === 'rooms' && <RoomsView />}
          {view === 'stream' && (
            <StreamView onBrowse={() => toggle('browser', true)} />
          )}
          {view === 'settings' && <SetupView section={section} />}
          {view === 'agents' && (
            <UnsentMessagesContext.Provider value={unsentMessages}>
              <TerminalsView onOpenChanges={() => toggle('changes', true)} />
            </UnsentMessagesContext.Provider>
          )}
        </div>
      ),
    },
    pane(
      'browser',
      t('panes.browser'),
      view === 'stream' || showsVirtual ? <EffectsBrowser /> : <BrowserPane />,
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
    pane('changes', t('panes.changes'), <ChangesPane />),
    {
      ...pane('agent', t('panes.agent'), <AgentPane />),
      tabBadge: agentIsMixing && (
        // A dot at the end of its name, which takes no room.
        <span className="relative -ml-1.5 h-4 w-0">
          <span className="sr-only">{t('bar.agentMixing')}</span>
          <BarMark className="bg-fg" testId="mixing-agent-mark" />
        </span>
      ),
    },
  ]
  const panels = showsVirtual
    ? allPanels.filter((panel) => panel.id !== 'detail')
    : allPanels
  return (
    <VirtualMixerContext value={showsVirtual ? openMixer.id : null}>
      <ControlBarSlotContext.Provider value={barSlots}>
        <Page testId="mixing-page">
          {!isPhone ? (
            <h1 className="sr-only">{t('title')}</h1>
          ) : (
            !sectionHasHeader && (
              <MixingPhoneHeader
                showsStrips={showsStrips}
                toolsRef={barToolsRef}
                onVirtualDialog={onVirtualDialog}
              />
            )
          )}
          <ControlBar
            view={view}
            onView={onView}
            showsStrips={showsStrips}
            isWide={isWide}
            hiddenPanes={hiddenPanes}
            showViews={showViews}
            tabsRef={barTabsRef}
            toolsRef={barToolsRef}
            onVirtualDialog={onVirtualDialog}
          />
          <MapBar isConnected={isConnected} canControl={canControl} />
          {/* Down to the window's edge, but for the gap the bar has over it. Never shorter than the strips (tall ones need more) and the open Detail pane: a short window scrolls instead. */}
          <div
            className={`flex min-h-0 flex-1 flex-col lg:-mt-1 lg:-mb-3 ${
              layout.detail && !showsVirtual
                ? 'lg:min-h-[calc(34.25rem+22rem)] lg:has-[[data-strip-size=tall]]:min-h-[calc(46.25rem+22rem)]'
                : 'lg:min-h-[33.5rem] lg:has-[[data-strip-size=tall]]:min-h-[45.5rem]'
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
          {monitor.isOpen && (
            <MonitorAudioModal onClose={monitor.closeMonitor} />
          )}
        </Page>
      </ControlBarSlotContext.Provider>
    </VirtualMixerContext>
  )
}
