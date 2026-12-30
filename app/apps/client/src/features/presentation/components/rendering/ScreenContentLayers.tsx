import { CountdownOverlay } from '~/features/countdown/components/CountdownOverlay'
import { OnScreenShare } from './OnScreenShare'
import { ScreenContent, type ScreenContentProps } from './ScreenContent'
import type { ContentData, NextSlideData } from './types'
import type { ShownContent } from '../../hooks/useContentTypeHandoff'
import { useLeavingCount } from '../../hooks/useLeavingCount'
import type { ShareOnScreen } from '../../hooks/useShareOnScreen'
import { slideLayerKey } from '../../utils/slideKind'

interface ScreenContentLayersProps extends ScreenContentProps {
  /** The previous kind of slide, fading out with its own template (useContentTypeHandoff) */
  leaving?: ShownContent<ContentData, NextSlideData | undefined> | null
  /** The live screen share or web page, drawn over the content once its first frame is (usePresentationContent) */
  share?: ShareOnScreen | null
}

const LAYER_STYLE: React.CSSProperties = { position: 'absolute', inset: 0 }

/**
 * Draws the content and, while a new kind of slide comes (a song, then a
 * verse, or another template), the old one fading out before it, drawn with
 * the template it was shown in. Each kind keeps its own ScreenContent, so the
 * old one plays its exit while the new one waits hidden
 * (useContentTypeHandoff), then enters. Each layer has a key of its own, kept
 * from its entrance to its exit: two with one key, as when a song comes back
 * while it still fades out, would leave the old one on the page for good.
 */
export function ScreenContentLayers({
  leaving = null,
  share,
  ...props
}: ScreenContentLayersProps) {
  const left = useLeavingCount(leaving)
  return (
    <div
      className="relative"
      style={{ width: props.containerWidth, height: props.containerHeight }}
    >
      {leaving && (
        <div
          key={`${slideLayerKey(leaving.contentType, leaving.screen)}|${left - 1}`}
          data-slide-layer={leaving.contentType}
          style={LAYER_STYLE}
          aria-hidden="true"
        >
          <ScreenContent
            {...props}
            screen={leaving.screen ?? props.screen}
            contentType={leaving.contentType}
            contentData={leaving.contentData}
            contentKey={leaving.contentKey}
            nextSlideData={leaving.nextSlideData}
            styleRanges={undefined}
            isVisible={false}
            videoSound={false}
          />
        </div>
      )}
      <div
        key={`${slideLayerKey(props.contentType, props.screen)}|${left}`}
        data-slide-layer={props.contentType}
        style={LAYER_STYLE}
      >
        <ScreenContent {...props} />
      </div>
      {/* Above the layers: it stays put as one kind of slide follows another */}
      <CountdownOverlay
        countdown={props.contentData?.countdown}
        screen={props.screen}
        contentType={props.contentType}
        containerWidth={props.containerWidth}
        containerHeight={props.containerHeight}
        isVisible={props.isVisible ?? true}
      />
      {share && <OnScreenShare share={share} />}
    </div>
  )
}
