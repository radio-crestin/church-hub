import { Disc3 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '~/ui/page'
import { AiMixingImportStrip } from './AiMixingImportStrip'
import { ImportDialog } from './ImportDialog'
import { LiveRecordingStrip } from './LiveRecordingStrip'
import { PendingRestoreNotice } from './PendingRestoreNotice'
import { PlayerPanel } from './PlayerPanel'
import { RecordingList } from './RecordingList'
import { RecordingsHeader, type RecordingsPanelKind } from './RecordingsHeader'
import { RecordPanel } from './RecordPanel'
import { SettingsPanel } from './SettingsPanel'
import { ToolError } from './ToolError'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useRecordingList } from '../hooks/useRecordingList'
import { useViewKey } from '../hooks/useViewKey'
import { channelOptions } from '../utils/channelOptions'
import { waitingRestores } from '../utils/waitingRestores'

interface RecordingsViewProps {
  /** The recording open in the player: the page's address keeps it, so a link opens it. */
  selectedId: string | undefined
  onSelect: (id: string) => void
}

/**
 * Recordings: each service recorded track by track over USB. The header
 * records and imports; a recording running shows its meters; the list opens
 * one in the player, which plays it back through the console.
 */
export function RecordingsView({ selectedId, onSelect }: RecordingsViewProps) {
  const { t } = useTranslation('mixing')
  const { isConnected, canControl, canSetup, mix } = useMixingConsole()
  const list = useRecordingList()
  const [panel, setPanel] = useState<RecordingsPanelKind | null>(null)
  const recordings = list.data?.recordings ?? []
  const running = recordings.find((r) => r.status === 'recording')
  const selected = recordings.find((r) => r.id === selectedId)

  const consoleBlocked = !canControl
    ? t('errors.noPermission')
    : !isConnected
      ? t('recordings.noConsole')
      : null
  const recordBlocked =
    consoleBlocked ?? (running ? t('recordings.alreadyRecording') : null)
  // A recording that starts closes Record, wherever it was started from.
  useEffect(() => {
    if (running) setPanel((open) => (open === 'record' ? null : open))
  }, [running])
  const toggle = (next: RecordingsPanelKind) =>
    setPanel(panel === next ? null : next)
  useViewKey(
    'r',
    recordBlocked === null && panel !== 'record'
      ? () => setPanel('record')
      : undefined,
  )

  return (
    <div
      data-testid="mixing-recordings"
      className="flex min-h-0 w-full flex-1 flex-col gap-3 lg:overflow-y-auto lg:pr-1 scrollbar-thin"
    >
      <RecordingsHeader
        disk={list.data?.disk}
        recordingTracks={running?.tracks.length}
        recordBlocked={recordBlocked}
        canImport={canControl}
        open={panel}
        onOpen={toggle}
      />
      <ToolError error={list.error} />
      {list.data && (
        <PendingRestoreNotice
          restores={waitingRestores(
            list.data.pendingRestores,
            running?.id,
            list.data.playing !== null,
          )}
          canRestore={isConnected && canControl}
        />
      )}
      {panel === 'record' && recordBlocked === null && (
        <RecordPanel disk={list.data?.disk} onClose={() => setPanel(null)} />
      )}
      {panel === 'import' && <ImportDialog onClose={() => setPanel(null)} />}
      {panel === 'settings' && (
        <SettingsPanel
          isConnected={isConnected}
          canControl={canControl}
          canSetup={canSetup}
          onClose={() => setPanel(null)}
        />
      )}
      {list.data?.aiMixingImport && (
        <AiMixingImportStrip
          running={list.data.aiMixingImport}
          canControl={canControl}
        />
      )}
      {running && (
        <LiveRecordingStrip recording={running} canControl={canControl} />
      )}
      {list.data && recordings.length === 0 ? (
        <EmptyState
          icon={Disc3}
          title={t('recordings.empty')}
          panel
          testId="mixing-recordings-empty"
        />
      ) : (
        <div className="flex min-h-0 flex-col gap-3 lg:min-h-[28rem] lg:flex-1 lg:flex-row">
          <section
            aria-label={t('recordings.listLabel')}
            className="flex min-h-0 flex-col rounded-xl border border-line bg-panel p-1.5 lg:w-80 lg:shrink-0 lg:overflow-y-auto scrollbar-thin"
          >
            {list.isLoading ? (
              <p className="px-3 py-6 text-sm text-fg-hint">
                {t('recordings.loading')}
              </p>
            ) : (
              <RecordingList
                recordings={recordings}
                selectedId={selectedId}
                playing={list.data?.playing ?? null}
                onSelect={onSelect}
                canControl={canControl}
              />
            )}
          </section>
          {selected ? (
            <PlayerPanel
              key={selected.id}
              recording={selected}
              playing={list.data?.playing ?? null}
              channels={channelOptions(mix, selected.channelNames, (number) =>
                t('recordings.player.channel', { number }),
              )}
              playBlocked={consoleBlocked}
              canControl={canControl}
            />
          ) : (
            recordings.length > 0 && (
              <p className="flex flex-1 items-center justify-center rounded-xl border border-line bg-panel p-6 text-sm text-fg-hint max-lg:hidden">
                {t('recordings.choose')}
              </p>
            )
          )}
        </div>
      )}
    </div>
  )
}
