import { ChevronRight, Circle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { LiveRecordingStrip } from './LiveRecordingStrip'
import { RecordPanel } from './RecordPanel'
import { ToolError } from './ToolError'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useRecordingList } from '../hooks/useRecordingList'
import { formatDateTime } from '../utils/formatDateTime'
import { formatDuration } from '../utils/formatDuration'

/** How many of the last recordings the pane lists. */
const RECENT = 4

interface RecordingsPaneProps {
  /** Opens the Recordings view: every recording, the player, import. */
  onOpenAll: () => void
}

/**
 * The Recordings pane beside any view: Record (its routing asked first, as
 * in the view), the recording running now with Pause and Stop, and the last
 * few recordings, with the way to all of them.
 */
export function RecordingsPane({ onOpenAll }: RecordingsPaneProps) {
  const { t, i18n } = useTranslation('mixing')
  const { isConnected, canControl } = useMixingConsole()
  const list = useRecordingList()
  const [recording, setRecording] = useState(false)
  const recordings = list.data?.recordings ?? []
  const running = recordings.find((r) => r.status === 'recording')
  const recent = recordings
    .filter((r) => r.status !== 'recording')
    .slice(0, RECENT)
  const blocked = !canControl
    ? t('errors.noPermission')
    : !isConnected
      ? t('recordings.noConsole')
      : null

  // A recording that starts closes Record.
  useEffect(() => {
    if (running) setRecording(false)
  }, [running])

  return (
    <div
      data-testid="mixing-recordings-pane"
      className="flex flex-col gap-3 p-3"
    >
      <ToolError error={list.error} />
      {running ? (
        <LiveRecordingStrip recording={running} canControl={canControl} />
      ) : recording && blocked === null ? (
        <RecordPanel
          disk={list.data?.disk}
          onClose={() => setRecording(false)}
        />
      ) : (
        <div className="flex flex-col gap-1.5">
          <Button
            size="sm"
            data-testid="mixing-recordings-pane-record"
            disabled={blocked !== null}
            onClick={() => setRecording(true)}
            className="w-fit max-md:h-11"
          >
            <Circle strokeWidth={2} className="h-3 w-3 fill-current" />
            {t('recordings.record')}
          </Button>
          {blocked && <p className="text-xs text-fg-hint">{blocked}</p>}
        </div>
      )}
      {recent.length > 0 && (
        <section
          aria-label={t('recordings.pane.recent')}
          className="flex flex-col gap-1"
        >
          <h3 className="text-xs font-medium text-fg-label">
            {t('recordings.pane.recent')}
          </h3>
          <ul className="-mx-2 flex flex-col">
            {recent.map((item) => (
              <li
                key={item.id}
                className="flex items-baseline gap-2 rounded-lg px-2 py-1.5 text-sm"
              >
                <span className="min-w-0 flex-1 truncate text-fg">
                  {item.name}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-fg-hint">
                  {formatDateTime(item.createdAt, i18n.language)} ·{' '}
                  {formatDuration(item.durationMs)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button
        type="button"
        onClick={onOpenAll}
        data-testid="mixing-recordings-pane-all"
        className="flex h-8 w-fit items-center gap-1.5 rounded-md text-sm text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
      >
        {t('recordings.pane.all')}
        <ChevronRight size={14} strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  )
}
