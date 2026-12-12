import { useLocalizedBookNames } from '~/features/bible/hooks'
import { ScreenPreview } from './ScreenPreview'
import { usePresentationContent } from '../hooks/usePresentationContent'
import { useScreen } from '../hooks/useScreen'

/**
 * A small live picture of what a screen shows now, in its own proportions,
 * inside a 16:9 frame: to tell screens apart at a glance.
 */
export function ScreenThumbnail({ screenId }: { screenId: number }) {
  const { getBookName } = useLocalizedBookNames()
  const { data: ownScreen } = useScreen(screenId)
  const { screen, contentType, contentData, contentKey, isVisible, share } =
    usePresentationContent({
      screen: ownScreen,
      includeNextSlide: false,
      getBookName,
    })
  const portrait = screen ? screen.height > screen.width * (9 / 16) : false

  return (
    <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-md bg-black">
      {screen && (
        <div
          className={`relative ${portrait ? 'h-full' : 'w-full'}`}
          style={{ aspectRatio: `${screen.width} / ${screen.height}` }}
        >
          <ScreenPreview
            screen={screen}
            contentType={contentType}
            contentData={contentData}
            contentKey={contentKey}
            isVisible={isVisible}
            share={share}
            playVideo={false}
          />
        </div>
      )}
    </div>
  )
}
