import { ScreenPreview } from './ScreenPreview'
import { useScreen } from '../hooks/useScreen'
import { useScreenContent } from '../hooks/useScreenContent'
import { useScreenSize } from '../hooks/useScreenSize'

/**
 * A small live picture of what a screen shows now, in its own proportions,
 * inside a 16:9 frame: to tell screens apart at a glance.
 */
export function ScreenThumbnail({ screenId }: { screenId: number }) {
  const { data: ownScreen } = useScreen(screenId)
  const {
    screen,
    contentType,
    contentData,
    contentKey,
    isVisible,
    nextSlideData,
    share,
  } = useScreenContent({ screen: ownScreen })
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
            playVideo={false}
          />
        </div>
      )}
    </div>
  )
}
