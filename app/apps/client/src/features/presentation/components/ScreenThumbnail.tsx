import { ScreenPreview } from './ScreenPreview'
import { useScreen } from '../hooks/useScreen'
import { useScreenContent } from '../hooks/useScreenContent'
import { useScreenSize } from '../hooks/useScreenSize'
import type { PresentationState } from '../types'

interface ScreenThumbnailProps {
  screenId: number
  /** What to draw, in place of what the screens show now. */
  state?: PresentationState
}

/**
 * A small live picture of what a screen shows now, in its own proportions,
 * inside a 16:9 frame: to tell screens apart at a glance.
 */
export function ScreenThumbnail({ screenId, state }: ScreenThumbnailProps) {
  const { data: ownScreen } = useScreen(screenId)
  const {
    screen,
    contentType,
    contentData,
    contentKey,
    isVisible,
    nextSlideData,
    share,
  } = useScreenContent({ screen: ownScreen, state })
  const size = useScreenSize(screen)
  const portrait = size ? size.height > size.width * (9 / 16) : false

  return (
    <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-md bg-black">
      {screen && size && (
        <div
          className={`relative ${portrait ? 'h-full' : 'w-full'}`}
          style={{ aspectRatio: `${size.width} / ${size.height}` }}
        >
          <ScreenPreview
            screen={screen}
            screenSize={size}
            contentType={contentType}
            contentData={contentData}
            contentKey={contentKey}
            isVisible={isVisible}
            nextSlideData={nextSlideData}
            share={share}
            thumbnail
          />
        </div>
      )}
    </div>
  )
}
