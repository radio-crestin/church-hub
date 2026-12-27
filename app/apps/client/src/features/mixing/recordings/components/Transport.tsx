import {
  AlignStartVertical,
  Flag,
  Pause,
  Play,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { LiveClock } from './LiveClock'
import { SectionControls } from './SectionControls'
import { useInfo } from '../../hooks/useInfoLine'
import type { AddMarker } from '../hooks/useAddMarker'
import type { Player } from '../hooks/usePlayer'
import type { TimelineView } from '../hooks/useTimelineView'
import { formatDuration } from '../utils/formatDuration'

interface TransportProps {
  player: Player
  title: string
  durationMs: number
  /** Why it can't play now; null: it can. */
  blocked: string | null
  /** The timeline below: its zoom, and how much of it is on screen. */
  view: Pick<TimelineView, 'zoomIn' | 'zoomOut' | 'visibleMs'>
  /** Puts a marker at the playhead; absent for who may only look. */
  marker?: AddMarker
  /** Line up two mics: open, and how to open or close it; absent while it can't be read. */
  align?: { open: boolean; onToggle: () => void }
}

const button =
  'flex h-8 w-8 items-center justify-center rounded-lg bg-field text-fg hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-40 disabled:hover:bg-field max-md:h-11 max-md:w-11'

/** Play/pause, stop, the position over the length, the section that repeats, a marker at the playhead, and the timeline's zoom. */
export function Transport({
  player,
  title,
  durationMs,
  blocked,
  view,
  marker,
  align,
}: TransportProps) {
  const { t } = useTranslation('mixing')
  const playing = player.status === 'playing'
  const disabled = blocked !== null || player.busy
  const playInfo = useInfo(blocked ?? t('recordings.info.play'))
  const stopInfo = useInfo(t('recordings.info.stop'))
  const markerInfo = useInfo(t('recordings.info.marker'))
  const zoomInfo = useInfo(t('recordings.info.zoom'))
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-line px-3 py-2">
      <button
        type="button"
        data-testid="mixing-recordings-play"
        aria-label={
          playing ? t('recordings.player.pause') : t('recordings.player.play')
        }
        data-tooltip={
          blocked ??
          (playing
            ? t('recordings.player.pauseKey')
            : t('recordings.player.playKey'))
        }
        disabled={disabled}
        {...playInfo}
        onClick={playing ? player.pause : player.play}
        className={button}
      >
        {playing ? (
          <Pause strokeWidth={1.75} className="h-4 w-4" />
        ) : (
          <Play strokeWidth={1.75} className="h-4 w-4" />
        )}
      </button>
      <button
        type="button"
        data-testid="mixing-recordings-stop"
        aria-label={t('recordings.player.stop')}
        {...stopInfo}
        disabled={player.status === 'stopped' || player.busy}
        onClick={player.stop}
        className={button}
      >
        <Square strokeWidth={1.75} className="h-3.5 w-3.5" />
      </button>
      <span className="px-1 text-sm text-fg tabular-nums">
        <LiveClock
          timeAt={player.positionAt}
          tenths
          testId="mixing-recordings-position"
        />
        <span className="text-fg-hint"> / {formatDuration(durationMs)}</span>
      </span>
      <SectionControls player={player} visibleMs={view.visibleMs} />
      {marker && (
        <HeaderIconButton
          label={t('changes.addMarker')}
          tooltip={t('recordings.player.markerHint')}
          disabled={marker.isPending}
          onClick={() => marker.add(player.positionAt(performance.now()))}
          {...markerInfo}
          data-testid="mixing-recordings-marker"
        >
          <Flag strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      )}
      <HeaderIconButton
        label={t('recordings.player.zoomOut')}
        tooltip={t('recordings.player.zoomOutHint')}
        disabled={!view.zoomOut}
        onClick={view.zoomOut}
        {...zoomInfo}
        data-testid="mixing-recordings-zoom-out"
      >
        <ZoomOut strokeWidth={1.5} className="h-4 w-4" />
      </HeaderIconButton>
      <HeaderIconButton
        label={t('recordings.player.zoomIn')}
        tooltip={t('recordings.player.zoomInHint')}
        disabled={!view.zoomIn}
        onClick={view.zoomIn}
        {...zoomInfo}
        data-testid="mixing-recordings-zoom-in"
      >
        <ZoomIn strokeWidth={1.5} className="h-4 w-4" />
      </HeaderIconButton>
      {align && (
        <HeaderIconButton
          label={t('recordings.align.open')}
          tooltip={t('recordings.align.open')}
          pressed={align.open}
          onClick={align.onToggle}
          data-testid="mixing-recordings-align-open"
        >
          <AlignStartVertical strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      )}
      <h3 className="ml-auto min-w-0 truncate text-sm font-medium text-fg max-sm:basis-full max-sm:ml-0">
        {title}
      </h3>
    </div>
  )
}
