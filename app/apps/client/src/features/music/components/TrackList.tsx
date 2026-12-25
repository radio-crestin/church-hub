import { useTranslation } from 'react-i18next'

import { SongSuggestionsBanner } from '~/features/song-music/components/SongSuggestionsBanner'
import { useTrackSongMenu } from '~/features/song-music/hooks/useTrackSongMenu'
import { useTrackSongs } from '~/features/song-music/hooks/useTrackSongs'
import { TRACK_GRID, TrackRow } from './TrackRow'
import type { LibraryTrack } from '../types'

interface TrackListProps {
  tracks: LibraryTrack[]
  currentFileId: number | null
  isPlaying: boolean
  onPlay: (track: LibraryTrack) => void
  onAddToQueue: (track: LibraryTrack) => void
  onPickPlaylist: (track: LibraryTrack) => void
  onCreatePlaylistWith: (track: LibraryTrack) => void
  onRemoveFromPlaylist?: (track: LibraryTrack) => void
  onTogglePlayback: () => void
}

/** The tracks under their column titles, with the songs they play. */
export function TrackList({
  tracks,
  currentFileId,
  ...rowProps
}: TrackListProps) {
  const { t } = useTranslation('music')
  const songs = useTrackSongs(tracks)
  const { songMenuItems, songDialogs } = useTrackSongMenu()

  return (
    <div className="@container">
      <div
        className={`${TRACK_GRID} hidden px-3 pb-2 text-xs font-medium text-fg-hint @md:grid`}
      >
        <span>{t('tracks.columns.title')}</span>
        <span className="hidden @3xl:block">{t('tracks.columns.artist')}</span>
        <span>{t('tracks.columns.plays')}</span>
        <span>{t('tracks.columns.lastPlayed')}</span>
      </div>
      <SongSuggestionsBanner
        count={songs.suggested.size}
        isBusy={songs.isBusy}
        onConfirmAll={() => songs.confirm([...songs.suggested.values()])}
      />
      <div className="space-y-0.5" data-testid="music-track-list">
        {tracks.map((track) => (
          <TrackRow
            key={track.playlistItemId ?? track.id}
            track={track}
            suggestion={songs.suggested.get(track.id)}
            isAnswering={songs.isBusy}
            onConfirmSong={(suggestion) => songs.confirm([suggestion])}
            onRejectSong={songs.reject}
            songMenuItems={songMenuItems}
            isCurrent={track.id === currentFileId}
            {...rowProps}
          />
        ))}
      </div>
      {songDialogs}
    </div>
  )
}
