import { Link2, ListMinus, ListMusic, ListPlus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { TrackSongSuggestion } from '~/features/song-music/components/TrackSongSuggestion'
import type { SongSuggestion } from '~/features/song-music/types'
import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { CurrentTrackToggle } from './CurrentTrackToggle'
import type { LibraryTrack } from '../types'
import { formatLastPlayed, trackTitle } from '../utils'

/**
 * The columns the header and the rows share, by the list's own width (its
 * panel can be narrow on a wide screen): title and buttons; then plays and
 * last played; then the artist too.
 */
export const TRACK_GRID =
  'grid-cols-[minmax(0,1fr)_2.5rem_2rem] items-center gap-x-3 @md:grid-cols-[minmax(0,1fr)_4.5rem_6.5rem_2.5rem_2rem] @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_4.5rem_6.5rem_5.5rem_2rem]'

/** What a row does about the song its track plays. */
export interface TrackSongActions {
  isAnswering: boolean
  onConfirmSong: (suggestion: SongSuggestion) => void
  onRejectSong: (suggestion: SongSuggestion) => void
  songMenuItems: (track: LibraryTrack) => ActionMenuItem[]
}

interface TrackRowProps extends TrackSongActions {
  track: LibraryTrack
  /** The song Church Hub thinks it plays, until a person answers. */
  suggestion?: SongSuggestion
  /** The player's current track, playing or paused. */
  isCurrent: boolean
  isPlaying: boolean
  onPlay: (track: LibraryTrack) => void
  onTogglePlayback: () => void
  onAddToQueue: (track: LibraryTrack) => void
  onPickPlaylist: (track: LibraryTrack) => void
  onCreatePlaylistWith: (track: LibraryTrack) => void
  onRemoveFromPlaylist?: (track: LibraryTrack) => void
}

/**
 * A track, called by its song once it has one, its file's name under it: a
 * click plays it, "+ queue" queues it, ⋮ files it in a playlist.
 * The current track pauses and resumes from its marker beside the title.
 */
export function TrackRow({
  track,
  suggestion,
  isAnswering,
  onConfirmSong,
  onRejectSong,
  songMenuItems,
  isCurrent,
  isPlaying,
  onPlay,
  onTogglePlayback,
  onAddToQueue,
  onPickPlaylist,
  onCreatePlaylistWith,
  onRemoveFromPlaylist,
}: TrackRowProps) {
  const { t, i18n } = useTranslation('music')
  const title = trackTitle(track)
  const lastPlayed = track.lastPlayedAt
    ? formatLastPlayed(track.lastPlayedAt, i18n.language)
    : '—'

  const detail = track.song ? track.filename : track.artist
  const linkIcon = track.song && (
    <Link2 className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
  )

  const menuItems: ActionMenuItem[] = [
    ...songMenuItems(track),
    {
      id: 'add-to-playlist',
      label: t('playlist.addTo'),
      icon: <ListMusic className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: () => onPickPlaylist(track),
      testId: 'music-add-to-playlist',
    },
    {
      id: 'new-playlist',
      label: t('tracks.newPlaylistWith'),
      icon: <Plus className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: () => onCreatePlaylistWith(track),
      testId: 'music-new-playlist-with-track',
    },
    ...(onRemoveFromPlaylist
      ? [
          {
            id: 'remove-from-playlist',
            label: t('tracks.removeFromPlaylist'),
            icon: <ListMinus className="h-4 w-4" strokeWidth={1.5} />,
            onSelect: () => onRemoveFromPlaylist(track),
            testId: 'music-remove-from-playlist',
          },
        ]
      : []),
  ]

  return (
    <div
      role="button"
      tabIndex={0}
      data-testid="music-track-row"
      data-current={isCurrent || undefined}
      aria-current={isCurrent || undefined}
      onClick={() => onPlay(track)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onPlay(track)
        }
      }}
      className={`group/row grid ${TRACK_GRID} cursor-pointer rounded-lg px-3 py-2 text-sm transition-colors ${
        isCurrent
          ? 'bg-live-tint text-fg ring-1 ring-inset ring-live'
          : 'text-fg-body hover:bg-hover'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        {isCurrent && (
          <CurrentTrackToggle
            isPlaying={isPlaying}
            onToggle={onTogglePlayback}
          />
        )}
        <div className="min-w-0">
          <p className="truncate font-medium" data-testid="music-track-title">
            {title}
          </p>
          {/* One line each, so nothing inside sticks out past the row while
              it truncates: the full meta on a narrow row, the file (or the
              artist) alone once the plays and date have their own columns. */}
          <p className="flex items-center gap-1 text-xs text-fg-hint @md:hidden">
            {linkIcon}
            <span className="truncate">
              {[
                detail,
                t('tracks.plays', { count: track.playCount }),
                lastPlayed,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
          <p
            className={`hidden items-center gap-1 text-xs text-fg-hint @md:flex ${
              track.song ? '' : '@3xl:hidden'
            }`}
            data-testid={track.song ? 'music-track-file' : undefined}
          >
            {linkIcon}
            <span className="truncate">{detail}</span>
          </p>
        </div>
      </div>
      <span className="hidden truncate text-fg-label @3xl:block">
        {track.artist ?? '—'}
      </span>
      <span
        className="hidden tabular-nums text-fg-label @md:block"
        data-testid="music-track-plays"
      >
        {track.playCount}
      </span>
      <span
        className="hidden truncate text-fg-label @md:block"
        data-testid="music-track-last-played"
      >
        {lastPlayed}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onAddToQueue(track)
        }}
        aria-label={t('files.addToQueue')}
        data-testid="music-track-queue"
        className="flex items-center justify-center justify-self-end gap-1 rounded-lg px-2 py-1 touch:min-h-11 touch:min-w-11 text-xs font-medium text-fg-label hover:bg-hover hover:text-fg"
      >
        <ListPlus className="h-4 w-4" strokeWidth={1.5} />
        <span className="hidden @3xl:inline">{t('tracks.queue')}</span>
      </button>
      <div onClick={(e) => e.stopPropagation()}>
        <ActionMenu
          items={menuItems}
          label={t('tracks.more')}
          size="compact"
          testId="music-track-menu"
        />
      </div>
      {suggestion && (
        <TrackSongSuggestion
          suggestion={suggestion}
          isBusy={isAnswering}
          onConfirm={() => onConfirmSong(suggestion)}
          onReject={() => onRejectSong(suggestion)}
        />
      )}
    </div>
  )
}
