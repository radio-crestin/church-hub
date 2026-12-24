import { Loader2, Pause, Play, Timer, Unlink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ServerAudioPlayer } from '~/features/music/hooks'
import { formatDuration } from '~/features/music/utils'
import { SuggestionButtons } from './SuggestionButtons'
import type { SongMusicFile } from '../types'

interface SongMusicRowProps {
  file: SongMusicFile
  player: ServerAudioPlayer
  isBusy: boolean
  onLink: () => void
  onUnlink: () => void
  onSetTimes: () => void
}

const iconButton =
  'flex h-8 w-8 touch:h-11 touch:w-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50'

/** A song's music file: played from here, timed and unlinked; or suggested. */
export function SongMusicRow({
  file,
  player,
  isBusy,
  onLink,
  onUnlink,
  onSetTimes,
}: SongMusicRowProps) {
  const { t } = useTranslation('music')
  const { filename: name, suggestedBy, timing } = file
  const isCurrent = player.currentTrack?.fileId === file.fileId
  const isPlaying = isCurrent && player.state.isPlaying
  const isPreparing = isCurrent && player.state.isPreparing
  const Icon = isPreparing ? Loader2 : isPlaying ? Pause : Play

  const meta = suggestedBy
    ? t(`songs.panel.reason.${suggestedBy}`)
    : timing && timing.repeats > 1
      ? t('songs.panel.repeats', { count: timing.repeats })
      : null

  return (
    <li
      data-testid={suggestedBy ? 'song-music-suggestion' : 'song-music-row'}
      className="flex items-center gap-2 rounded-lg px-1.5 py-1.5"
    >
      <button
        type="button"
        onClick={() =>
          isCurrent ? player.togglePlayPause() : player.playFile(file.fileId)
        }
        disabled={isPreparing}
        title={t(isPlaying ? 'songs.panel.pause' : 'songs.panel.play', {
          name,
        })}
        aria-label={t(isPlaying ? 'songs.panel.pause' : 'songs.panel.play', {
          name,
        })}
        data-testid="song-music-play"
        className={`${iconButton} bg-field`}
      >
        <Icon
          className={`h-4 w-4 ${isPreparing ? 'animate-spin' : ''}`}
          strokeWidth={1.5}
        />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">{name}</p>
        <p className="truncate text-xs tabular-nums text-fg-hint">
          {[formatDuration(file.durationSeconds), meta]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      {suggestedBy ? (
        <SuggestionButtons
          confirmLabel={t('songs.panel.confirm')}
          rejectLabel={t('songs.panel.reject')}
          isBusy={isBusy}
          onConfirm={onLink}
          onReject={onUnlink}
        />
      ) : (
        <>
          <button
            type="button"
            onClick={onSetTimes}
            data-testid="song-music-times"
            className="flex h-8 touch:h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Timer className="h-4 w-4" strokeWidth={1.5} />
            {t('songs.times')}
          </button>
          <button
            type="button"
            onClick={onUnlink}
            disabled={isBusy}
            title={t('songs.panel.unlink')}
            aria-label={t('songs.panel.unlink')}
            data-testid="song-music-unlink"
            className={iconButton}
          >
            <Unlink className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </>
      )}
    </li>
  )
}
