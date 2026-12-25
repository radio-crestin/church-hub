import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MediaUnavailable } from '~/features/background-media/components/MediaUnavailable'
import { useMediaUrl } from '~/features/background-media/hooks/useMediaUrl'
import type { BackgroundMedia } from '~/features/background-media/service/types'
import { createLogger } from '~/utils/logger'

const logger = createLogger('app:gallery:preview')

/**
 * The previewed image, or the video with its controls: how much of it has
 * come while a phone fetches it, and why when it can't be shown.
 */
export function GalleryPreviewMedia({ media }: { media: BackgroundMedia }) {
  const { t } = useTranslation('gallery')
  const { src, unavailable, progress } = useMediaUrl(media.url)
  const [failed, setFailed] = useState(false)

  if (unavailable || failed) {
    const cantDraw = media.kind === 'video' ? 'unsupported' : 'broken'
    return (
      <div className="relative aspect-video w-full">
        <MediaUnavailable kind={media.kind} problem={unavailable ?? cantDraw} />
      </div>
    )
  }
  if (!src) {
    return (
      <div
        role="status"
        data-testid="gallery-preview-loading"
        className="flex aspect-video w-full flex-col items-center justify-center gap-2 text-sm text-white/70"
      >
        <Loader2 className="size-6 animate-spin" aria-hidden="true" />
        <span className="tabular-nums">
          {progress === null
            ? t('preview.loading')
            : t('preview.loadingPercent', {
                percent: Math.round(progress * 100),
              })}
        </span>
      </div>
    )
  }
  const onError = () => {
    logger.warn(`${media.id} can't be shown here`)
    setFailed(true)
  }
  if (media.kind === 'image') {
    return (
      <img
        src={src}
        alt=""
        draggable={false}
        onError={onError}
        className="max-h-[75vh] max-w-full object-contain"
      />
    )
  }
  return (
    <video
      src={src}
      controls
      autoPlay
      muted
      loop
      playsInline
      onError={onError}
      className="max-h-[75vh] w-full object-contain"
    />
  )
}
