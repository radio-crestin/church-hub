import { useTranslation } from 'react-i18next'

interface MusicSourceListProps {
  /** The folders, or the playlists, of the Music page. */
  sources: { id: number; name: string; trackCount: number }[]
  chosen: number | null
  onChoose: (id: number) => void
  /** What to do when there are none. */
  empty: string
}

/** Where a music item's tracks come from: one folder, or one playlist. */
export function MusicSourceList({
  sources,
  chosen,
  onChoose,
  empty,
}: MusicSourceListProps) {
  const { t } = useTranslation('schedules')
  if (sources.length === 0) {
    return <p className="text-sm text-fg-hint">{empty}</p>
  }
  return (
    <div className="space-y-1" role="radiogroup">
      {sources.map(({ id, name, trackCount }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={id === chosen}
          onClick={() => onChoose(id)}
          className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm ${
            id === chosen
              ? 'bg-selected text-fg'
              : 'text-fg-body hover:bg-hover'
          }`}
        >
          <span className="truncate font-medium">{name}</span>
          <span className="shrink-0 text-xs text-fg-hint tabular-nums">
            {t('mediaItems.music.trackCount', { count: trackCount })}
          </span>
        </button>
      ))}
    </div>
  )
}
