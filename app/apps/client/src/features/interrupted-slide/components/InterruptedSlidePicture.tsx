import { useMemo } from 'react'

import { ScreenThumbnail } from '~/features/presentation/components/ScreenThumbnail'
import { usePreviewScreen } from '~/features/presentation/hooks/usePreviewScreen'
import type { PresentationState } from '~/features/presentation/types'
import type { InterruptedSlide } from '../types'

/** The slide as the screen showed it; nothing plays or goes up from here. */
export function InterruptedSlidePicture({
  slide,
  className,
}: {
  slide: InterruptedSlide
  /** Its width; it is 16:9. */
  className: string
}) {
  const { previewScreen, canView } = usePreviewScreen()
  const state = useMemo<PresentationState>(
    () => ({
      currentSongSlideId: null,
      lastSongSlideId: null,
      isPresenting: true,
      isHidden: false,
      temporaryContent: slide.content,
      slideHighlights: [],
      updatedAt: slide.shownAt,
    }),
    [slide],
  )
  if (!canView) return null

  return (
    <span
      aria-hidden
      data-testid="interrupted-slide-picture"
      className={`pointer-events-none flex aspect-video shrink-0 overflow-hidden rounded-md bg-black ${className}`}
    >
      {previewScreen && (
        <ScreenThumbnail screenId={previewScreen.id} state={state} />
      )}
    </span>
  )
}
