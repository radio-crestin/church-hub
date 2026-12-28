import { Link } from '@tanstack/react-router'
import { Pause, Play, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PlayingBars } from '~/features/music/components/PlayingBars'
import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { usePlayingRecording } from '../hooks/usePlayingRecording'
import { useRecordingAction } from '../hooks/useRecordingAction'
import { openedRecordingState } from '../utils/openedRecordingState'

const ICON_BUTTON = 'h-7 w-7 shrink-0 text-fg max-md:h-9 max-md:w-9'

/**
 * The recording that plays through the mixer, or is paused, as the sidebar's
 * own section above the music's and in its look: the name (it opens the
 * recording), then play or pause, and stop. Gone once it stops or ends.
 * Collapsed to icons, only play or pause, named after the recording. A long
 * name never widens the menu (`contain`).
 */
export function SidebarRecording({
  isCollapsed,
  onNavigate,
}: {
  isCollapsed: boolean
  /** The recording was opened: the phone's menu closes. */
  onNavigate: () => void
}) {
  const { t } = useTranslation('sidebar')
  const { hasPermission } = usePermissions()
  const playback = usePlayingRecording()
  const update = useRecordingAction<{ paused: boolean }>('playback_update')
  const stop = useRecordingAction<object>('playback_stop')

  if (!playback) return null

  const { title, recordingId } = playback
  const isPlaying = playback.status === 'playing'
  const busy = update.isPending || stop.isPending
  const canControl = hasPermission('mixing.control')
  const hiddenWhenCollapsed = isCollapsed ? 'md:hidden' : ''
  const Icon = isPlaying ? Pause : Play

  return (
    <section
      aria-label={t('recording.playing')}
      data-testid="sidebar-recording"
      data-state={playback.status}
      className={`shrink-0 border-t border-line p-2 [contain:inline-size] ${
        isCollapsed && !canControl ? 'md:hidden' : ''
      }`}
    >
      <div
        className={`flex items-center gap-1 ${isCollapsed ? 'md:justify-center' : ''}`}
      >
        <Link
          to="/mixing"
          search={{ view: 'recordings', recording: recordingId }}
          state={openedRecordingState}
          onClick={onNavigate}
          aria-label={t('recording.open', { title })}
          data-tooltip={title}
          data-testid="sidebar-recording-open"
          className={`flex h-9 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 [-webkit-touch-callout:none] hover:bg-hover active:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus max-md:h-11 ${hiddenWhenCollapsed}`}
        >
          <span className="flex w-[18px] shrink-0 justify-center">
            <PlayingBars
              animated={isPlaying}
              className={isPlaying ? 'text-live' : 'text-fg-label'}
            />
          </span>
          <span className="min-w-0 truncate text-sm font-medium text-fg">
            {title}
          </span>
        </Link>
        {canControl && (
          <>
            <Button
              variant="ghost"
              size="icon"
              className={ICON_BUTTON}
              disabled={busy}
              onClick={() => update.mutate({ paused: isPlaying })}
              aria-label={t(isPlaying ? 'recording.pause' : 'recording.play', {
                title,
              })}
              data-tooltip={t(
                isPlaying ? 'recording.pause' : 'recording.play',
                { title },
              )}
              data-testid="sidebar-recording-play-pause"
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={`${ICON_BUTTON} ${hiddenWhenCollapsed}`}
              disabled={busy}
              onClick={() => stop.mutate({})}
              aria-label={t('recording.stop')}
              data-tooltip={t('recording.stop')}
              data-testid="sidebar-recording-stop"
            >
              <Square className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Button>
          </>
        )}
      </div>
    </section>
  )
}
