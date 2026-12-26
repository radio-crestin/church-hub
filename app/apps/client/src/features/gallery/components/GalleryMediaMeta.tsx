import { useTranslation } from 'react-i18next'

import type { BackgroundMedia } from '~/features/background-media/service/types'
import { formatFileSize } from '~/utils/formatFileSize'

interface GalleryMediaMetaProps {
  media: BackgroundMedia
  className?: string
}

/**
 * A file's size and upload date, in the app's language, and whether it is
 * kept only on this computer (the church's storage refused it).
 */
export function GalleryMediaMeta({
  media,
  className = '',
}: GalleryMediaMetaProps) {
  const { t, i18n } = useTranslation('gallery')
  const uploadedAt = new Date(media.createdAt)
  const localOnly =
    media.cloud === 'file_too_large' || media.cloud === 'quota_exceeded'

  return (
    <p className={`flex min-w-0 items-center gap-1.5 text-xs ${className}`}>
      <span className="shrink-0 tabular-nums">
        {formatFileSize(media.size, i18n.language)}
      </span>
      <span aria-hidden="true">·</span>
      <time dateTime={uploadedAt.toISOString()} className="truncate">
        {uploadedAt.toLocaleDateString(i18n.language, { dateStyle: 'medium' })}
      </time>
      {localOnly && (
        <>
          <span aria-hidden="true">·</span>
          <span
            data-testid="gallery-local-only"
            data-tooltip={t(`item.localOnlyReason.${media.cloud}`)}
            className="truncate"
          >
            {t('item.localOnly')}
            <span className="sr-only">
              {`: ${t(`item.localOnlyReason.${media.cloud}`)}`}
            </span>
          </span>
        </>
      )}
    </p>
  )
}
