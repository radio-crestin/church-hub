import { MonitorPlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SongShown } from '../types'

interface SongShownRowProps {
  entry: SongShown
  /** It is the song whose page this is. */
  isActive: boolean
  onOpen: (songId: number) => void
  /** Shows it on the screens again; left out for who may not. */
  onPresent?: (songId: number) => void
}

/** A song and the time it was shown: a click opens it, its button shows it again. */
export function SongShownRow({
  entry: { songId, title, shownAt },
  isActive,
  onOpen,
  onPresent,
}: SongShownRowProps) {
  const { t, i18n } = useTranslation('songs')
  const content = (
    <>
      <span className="w-10 flex-none text-xs text-fg-hint tabular-nums">
        {new Date(shownAt).toLocaleTimeString(i18n.language, {
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        })}
      </span>
      <span
        className={`min-w-0 flex-1 truncate text-sm font-medium ${songId === null ? 'text-fg-hint' : 'text-fg'}`}
      >
        {title}
      </span>
    </>
  )
  const rowClass =
    'flex min-h-9 min-w-0 flex-1 items-center gap-2 py-1.5 pl-2 text-left touch:min-h-11'

  // Deleted since: its showing stays, with nothing left to open.
  if (songId === null) {
    return (
      <div className={rowClass} data-testid="song-shown">
        {content}
      </div>
    )
  }
  return (
    <div
      data-testid="song-shown"
      className={`flex items-center gap-1 rounded-lg pr-1 transition-colors ${isActive ? 'bg-selected' : 'hover:bg-hover'}`}
    >
      <button
        type="button"
        onClick={() => onOpen(songId)}
        aria-current={isActive || undefined}
        data-tooltip={title}
        className={`${rowClass} rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus`}
      >
        {content}
      </button>
      {onPresent && (
        <button
          type="button"
          onClick={() => onPresent(songId)}
          aria-label={t('bookmarks.present')}
          data-testid="song-shown-present"
          className="flex h-7 w-7 flex-none items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg touch:h-11 touch:w-11"
        >
          <MonitorPlay size={16} strokeWidth={1.5} />
        </button>
      )}
    </div>
  )
}
