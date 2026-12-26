import type { BackgroundMedia } from '~/features/background-media/service/types'

interface GalleryMediaNameProps {
  media: BackgroundMedia
  className?: string
}

/**
 * The name a file was uploaded with, on one line (the whole name on hover).
 * Files from before names were kept have none, and show nothing here.
 */
export function GalleryMediaName({
  media,
  className = '',
}: GalleryMediaNameProps) {
  if (!media.name) return null
  return (
    <p
      data-testid="gallery-item-name"
      data-tooltip={media.name}
      className={`min-w-0 truncate text-sm ${className}`}
    >
      {media.name}
    </p>
  )
}
