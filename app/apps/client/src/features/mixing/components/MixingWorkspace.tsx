import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { Page } from '~/ui/page'
import type { MixingPageProps } from './MixingPage'
import { MixerView } from './mixer/MixerView'
import { ControlBar } from './workspace/ControlBar'
import { MixerDialogs } from './workspace/MixerDialogs'
import { MixingPhoneHeader } from './workspace/MixingPhoneHeader'
import { PanesAround } from './workspace/PanesAround'
import { useMoveSelection } from './workspace/useMoveSelection'
import { useWorkspaceShortcuts } from './workspace/useWorkspaceShortcuts'
import { MapBar } from '../agents/components/map/MapBar'
import { BroadcastView } from '../broadcast/components/BroadcastView'
import { useConsoleLink } from '../hooks/useConsoleLink'
import { useMixingConsole } from '../hooks/useMixingConsole'
import { useMixingPanes } from '../hooks/useMixingPanes'
import { useMixingSubscription } from '../hooks/useMixingSubscription'
import { useTimelineWatch } from '../hooks/useTimelineWatch'
import { useUndoRedo } from '../hooks/useUndoRedo'
import { useOpenMixer } from '../mixers/hooks/useOpenMixer'
import { VirtualMixerContext } from '../mixers/virtual/context/VirtualMixerContext'
import type { VirtualMixerDialog } from '../mixers/virtual/types'
import { MonitorAudioModal } from '../monitor/components/MonitorAudioModal'
import { useMonitorModal } from '../monitor/hooks/useMonitorModal'
import { useReadOwnWrites } from '../own-writes/useReadOwnWrites'
import { RecordingsView } from '../recordings/components/RecordingsView'
import { RoomsView } from '../rooms/components/RoomsView'
import { MixingTabs } from '../tabs/components/MixingTabs'
import { TabsSheet } from '../tabs/components/TabsSheet'
import { useMixingTabs } from '../tabs/hooks/useMixingTabs'
import { TerminalsView } from '../terminals/components/TerminalsView'
import { UnsentMessagesContext } from '../terminals/context/UnsentMessagesContext'
import { useTerminalOpened } from '../terminals/hooks/useTerminalOpened'
import { useUnsentMessages } from '../terminals/hooks/useUnsentMessages'
import type { MixingView } from '../types'

const NO_TABS: MixingView[] = []

/**
 * Mixer's page: the tabs, the open mixer's own bar over its faders, and the
 * page of the open tab with the panes one opened around it (PanesAround). On
 * a phone the mixer and the bar's buttons are in the page's top bar.
 */
export function MixingWorkspace({
  view,
  recording,
  isAlone,
  onNavigate,
}: MixingPageProps) {
  const { t } = useTranslation('mixing')
  const isPhone = useIsPhone()
  const { toggle, closeSheet } = useMixingPanes()
  const unsentMessages = useUnsentMessages()
  // On a phone the guides may lie over the conversation.
  useTerminalOpened(closeSheet)
  const history = useUndoRedo(true)
  const monitor = useMonitorModal()
  const { mixer: openMixer } = useOpenMixer()
  const { isConnected, canControl } = useMixingConsole()
  useMixingSubscription()
  useConsoleLink()
  // With Changes closed too: undo needs what was moved on the console itself.
  useTimelineWatch()
  useReadOwnWrites()

  const showsVirtual = view === 'mixer' && openMixer?.kind === 'virtual'
  const showsDesk = view === 'mixer' && !showsVirtual
  const [virtualDialog, setVirtualDialog] = useState<{
    mixer: string
    dialog: VirtualMixerDialog
  } | null>(null)
  // It goes with its desk: another page, another mixer.
  if (
    virtualDialog &&
    virtualDialog.mixer !== (showsVirtual ? openMixer.id : null)
  ) {
    setVirtualDialog(null)
  }
  const onVirtualDialog = showsVirtual
    ? (dialog: VirtualMixerDialog | null) =>
        setVirtualDialog(dialog && { mixer: openMixer.id, dialog })
    : undefined

  const tabs = useMixingTabs(view, onNavigate)
  const [isArranging, setIsArranging] = useState(false)

  useWorkspaceShortcuts({
    tabs: isAlone ? NO_TABS : tabs.arrangement.shown,
    onTab: tabs.open,
    onTogglePane: toggle,
    onUndo: canControl ? history.runUndo : undefined,
    onRedo: canControl ? history.runRedo : undefined,
    onMoveSelection: useMoveSelection(showsDesk),
  })

  const page = (
    <div
      id="mixing-view-panel"
      {...(isAlone
        ? { role: 'region', 'aria-label': t(`tabs.names.${view}`) }
        : { role: 'tabpanel', 'aria-labelledby': `mixing-tab-${view}` })}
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
      {showsDesk && <MixerView />}
      {view === 'recordings' && (
        <RecordingsView
          selectedId={recording}
          onSelect={(id) => onNavigate('recordings', { recording: id })}
        />
      )}
      {view === 'rooms' && <RoomsView />}
      {view === 'agents' && (
        <TerminalsView onOpenChanges={() => toggle('changes', true)} />
      )}
    </div>
  )

  return (
    <VirtualMixerContext value={showsVirtual ? openMixer.id : null}>
      <Page testId="mixing-page">
        {isPhone ? (
          <MixingPhoneHeader
            view={view}
            showsStrips={showsDesk}
            onVirtualDialog={onVirtualDialog}
            onArrangeTabs={isAlone ? undefined : () => setIsArranging(true)}
          />
        ) : (
          <h1 className="sr-only">{t('title')}</h1>
        )}
        {!isAlone && <MixingTabs tabs={tabs} isPhone={isPhone} />}
        {view === 'mixer' && !isPhone && (
          <ControlBar
            showsStrips={showsDesk}
            onVirtualDialog={onVirtualDialog}
          />
        )}
        <MapBar isConnected={isConnected} canControl={canControl} />
        <UnsentMessagesContext.Provider value={unsentMessages}>
          <PanesAround view={view} showsStrips={showsDesk}>
            {page}
          </PanesAround>
        </UnsentMessagesContext.Provider>
        {isArranging && (
          <TabsSheet tabs={tabs} onClose={() => setIsArranging(false)} />
        )}
        <MixerDialogs />
        {monitor.isOpen && <MonitorAudioModal onClose={monitor.closeMonitor} />}
      </Page>
    </VirtualMixerContext>
  )
}
