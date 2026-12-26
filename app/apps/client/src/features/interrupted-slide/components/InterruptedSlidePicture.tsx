import { useMemo } from 'react'

import { usePreviewScreen } from '~/features/presentation'
import { ScreenThumbnail } from '~/features/presentation/components/ScreenThumbnail'
import type { PresentationState } from '~/features/presentation/types'
import type { InterruptedSlide } from '../types'

/** The slide as the screen showed it; nothing plays or goes up from here. */
export function InterruptedSlidePicture({
  slide,
}: {
  slide: InterruptedSlide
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
      className="pointer-events-none flex aspect-video w-24 shrink-0 sm:w-32 overflow-hidden rounded-md bg-black"
    >
      {previewScreen && (
        <ScreenThumbnail screenId={previewScreen.id} state={state} />
      )}
    </span>
  )
}
