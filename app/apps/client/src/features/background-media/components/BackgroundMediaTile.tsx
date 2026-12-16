import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BackgroundMediaThumbnail } from './BackgroundMediaThumbnail'
import type { BackgroundMedia } from '../service'

interface BackgroundMediaTileProps {
  media: BackgroundMedia
  isSelected: boolean
  onSelect: () => void
  /** Omitted when the user may not delete media: the trash button is hidden */
  onDelete?: () => void
}

/** One uploaded file in the picker grid: click to use it, trash to delete it. */
export function BackgroundMediaTile({
  media,
  isSelected,
  onSelect,
  onDelete,
}: BackgroundMediaTileProps) {
  const { t } = useTranslation('presentation')

  return (
    <div
      data-testid="background-media-item"
      data-media-id={media.id}
      data-selected={isSelected}
      className={`relative aspect-video overflow-hidden rounded-lg bg-black ${
        isSelected
          ? 'ring-2 ring-fg ring-offset-1 ring-offset-panel'
          : 'ring-1 ring-line hover:ring-line-strong'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={isSelected}
        aria-label={t('screens.background.select')}
        title={t('screens.background.select')}
        className="absolute inset-0 h-full w-full"
      >
        <BackgroundMediaThumbnail media={media} />
      </button>
      {onDelete && (
        <button
          type="button"
          data-testid="background-media-delete"
          onClick={onDelete}
          aria-label={t('screens.background.delete')}
          title={t('screens.background.delete')}
          className="absolute top-1 right-1 rounded-md bg-black/60 p-1 text-white transition-colors hover:bg-danger-fill"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      )}
    </div>
  )
}
