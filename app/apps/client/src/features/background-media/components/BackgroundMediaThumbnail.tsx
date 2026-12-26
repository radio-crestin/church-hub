import { useIsNearView } from '~/hooks/useIsNearView'
import { MediaStill } from './MediaStill'
import type { BackgroundMedia } from '../service'

interface BackgroundMediaThumbnailProps {
  media: BackgroundMedia
}

/**
 * A still preview of an uploaded image or video (its first frame), loaded
 * when it is scrolled near: a gallery holds hundreds of large files.
 */
export function BackgroundMediaThumbnail({
  media,
}: BackgroundMediaThumbnailProps) {
  const [frameRef, isNear] = useIsNearView<HTMLSpanElement>('200px')

  return (
    <span ref={frameRef} className="relative block h-full w-full">
      {isNear && (
        <MediaStill
          kind={media.kind}
          url={media.url}
          testId="background-media-still"
        />
      )}
    </span>
  )
}
