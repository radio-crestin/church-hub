import { useIsNearView } from '~/hooks/useIsNearView'
import { MediaStill } from './MediaStill'
import { useMediaUrl } from '../hooks/useMediaUrl'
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
      {isNear && <LoadedThumbnail media={media} />}
    </span>
  )
}

function LoadedThumbnail({ media }: BackgroundMediaThumbnailProps) {
  const { src } = useMediaUrl(media.url)
  if (!src) return null
  return (
    <MediaStill kind={media.kind} src={src} testId="background-media-still" />
  )
}
