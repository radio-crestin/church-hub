import { ChevronDown, Music, Plus, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useServerAudioPlayer } from '~/features/music/hooks'
import { MusicFilePickerModal } from './MusicFilePickerModal'
import { MusicTimingDialog } from './MusicTimingDialog'
import { SongMusicRow } from './SongMusicRow'
import { useSongLinks } from '../hooks/useSongLinks'
import { useSongMusic } from '../hooks/useSongMusic'
import type { SongMusicFile } from '../types'

interface SongMusicPanelProps {
  songId: number
  songTitle: string
  isCollapsed?: boolean
  onToggleCollapse?: () => void
  /** Closes the sheet it sits in, on a phone. */
  onClose?: () => void
}

/**
 * The song page's "Music": the files that play this song, then the ones that
 * may, each confirmed or refused here as on the Music page.
 */
export function SongMusicPanel({
  songId,
  songTitle,
  isCollapsed = false,
  onToggleCollapse,
  onClose,
}: SongMusicPanelProps) {
  const { t } = useTranslation('music')
  const { data: files, isError } = useSongMusic(songId)
  const { link, unlink } = useSongLinks()
  const player = useServerAudioPlayer()
  const [isPicking, setPicking] = useState(false)
  const [timing, setTiming] = useState<SongMusicFile | null>(null)

  const linked = files?.filter((file) => !file.suggestedBy) ?? []
  const possible = files?.filter((file) => file.suggestedBy) ?? []

  const rows = (list: SongMusicFile[]) => (
    <ul className="space-y-0.5">
      {list.map((file) => (
        <SongMusicRow
          key={file.fileId}
          file={file}
          player={player}
          isBusy={link.isPending || unlink.isPending}
          onLink={() => link.mutate([{ fileId: file.fileId, songId }])}
          onUnlink={() => unlink.mutate({ fileId: file.fileId, songId })}
          onSetTimes={() => setTiming(file)}
        />
      ))}
    </ul>
  )

  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-panel"
      data-testid="song-music-panel"
    >
      <div
        data-panel-header
        className={`flex shrink-0 items-center gap-2 px-3 py-2 ${
          isCollapsed ? '' : 'border-b border-line'
        }`}
      >
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={!isCollapsed}
            aria-label={t('songs.panel.title')}
            data-testid="song-music-collapse"
            className="-ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-fg-hint hover:bg-hover"
          >
            <ChevronDown
              size={14}
              className={`transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`}
            />
          </button>
        )}
        <Music className="h-4 w-4 shrink-0 text-fg-label" strokeWidth={1.5} />
        <h2 className="min-w-0 truncate text-sm font-medium text-fg">
          {t('songs.panel.title')}
        </h2>
        {linked.length > 0 && (
          <span className="text-xs tabular-nums text-fg-hint">
            ({linked.length})
          </span>
        )}
        {possible.length > 0 && (
          <span
            className="text-xs font-medium tabular-nums text-fg-label"
            data-testid="song-music-possible-count"
          >
            +{possible.length}
          </span>
        )}
        <button
          type="button"
          onClick={() => setPicking(true)}
          data-testid="song-music-add"
          className="ml-auto inline-flex h-7 touch:h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-fg-label transition-colors hover:bg-hover hover:text-fg"
        >
          <Plus size={14} strokeWidth={1.75} />
          {t('songs.panel.add')}
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('songs.panel.close')}
            data-testid="song-music-close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {!isCollapsed && isError && !files && (
        <p className="px-3.5 py-3 text-sm text-danger" role="alert">
          {t('songs.panel.loadError')}
        </p>
      )}
      {!isCollapsed && files && (
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {files.length === 0 && (
            <p className="px-1.5 py-1 text-sm text-fg-hint">
              {t('songs.panel.empty')}
            </p>
          )}
          {rows(linked)}
          {possible.length > 0 && (
            <div
              className={
                linked.length > 0 ? 'mt-2 border-t border-line pt-2' : ''
              }
            >
              <h3 className="mb-1 flex items-center gap-1.5 px-1.5 text-xs font-medium text-fg-label">
                <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
                {t('songs.panel.possible')}
              </h3>
              {rows(possible)}
            </div>
          )}
        </div>
      )}

      {isPicking && (
        <MusicFilePickerModal
          onPick={(fileId) => {
            link.mutate([{ fileId, songId }])
            setPicking(false)
          }}
          onClose={() => setPicking(false)}
        />
      )}
      {timing && (
        <MusicTimingDialog
          fileId={timing.fileId}
          canRepeat={timing.format === 'midi'}
          songTitle={songTitle}
          onClose={() => setTiming(null)}
        />
      )}
    </div>
  )
}
