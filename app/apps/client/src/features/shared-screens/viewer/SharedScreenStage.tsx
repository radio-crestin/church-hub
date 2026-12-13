import { useEffect, useRef, useState } from 'react'

import { CrossfadeScreenBackground } from '~/features/presentation/components/rendering/CrossfadeScreenBackground'
import { ScreenContentLayers } from '~/features/presentation/components/rendering/ScreenContentLayers'
import { TypewriterContext } from '~/features/presentation/components/rendering/TypewriterContext'
import { backgroundTransition } from '~/features/presentation/components/rendering/utils/backgroundTransition'
import { usePresentationContent } from '~/features/presentation/hooks/usePresentationContent'
import type { ViewerFrame } from './toFrame'
import type { ViewerLayout } from './useViewerLayout'
import { ViewerVideoNotice } from './ViewerVideoNotice'
import type { WatchVideoBlock } from './watchVideoSource'

/** The box's size as drawn, for the text to fit it (as ScreenRenderer). */
function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () =>
      setSize({ width: box.clientWidth, height: box.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { ref, size }
}

interface SharedScreenStageProps {
  frame: ViewerFrame
  /** Why the screen's shared video can't play here, if it can't. */
  videoBlock: WatchVideoBlock
  layout: ViewerLayout
}

/** The content's box inside the stage: clear of a phone's notch and corners, and the app banner. */
const SAFE_AREA = {
  top: 'var(--top-inset)',
  right: 'env(safe-area-inset-right)',
  bottom: 'env(safe-area-inset-bottom)',
  left: 'env(safe-area-inset-left)',
}

/**
 * The shared screen, drawn here as the projector draws it (the same
 * presentation pipeline: usePresentationContent, its layers, its
 * background and transitions, the live screen share over them). As shared:
 * as large as the window allows at the screen's proportions, centred on
 * black. Fitted to a phone: over the whole window, the screen's layout
 * stretched to it (as a phone opening the screen itself draws it), its
 * text as large as its box allows and the share fitted inside, the
 * background under the notch, the content clear of it.
 */
export function SharedScreenStage({
  frame,
  videoBlock,
  layout,
}: SharedScreenStageProps) {
  const { ref, size } = useBoxSize()
  const shown = usePresentationContent({
    screen: frame.screen,
    obsSceneName: frame.obsScene,
  })
  const screen = shown.screen ?? frame.screen
  const ratio = frame.screen.width / frame.screen.height
  const fit = layout === 'fit'
  // The share's frames haven't come: the slide before it stays, and why.
  const waitingVideo = shown.share && !shown.share.shown ? videoBlock : null

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black">
      <div
        data-testid="shared-screen-stage"
        data-layout={layout}
        className="relative overflow-hidden"
        style={
          fit
            ? { width: '100%', height: '100%' }
            : {
                aspectRatio: `${frame.screen.width} / ${frame.screen.height}`,
                width: `min(100vw, calc(100dvh * ${ratio}))`,
              }
        }
      >
        <CrossfadeScreenBackground
          {...backgroundTransition({
            screen,
            contentType: shown.contentType,
            contentData: shown.contentData,
            leaving: shown.leaving,
          })}
        />
        <div
          ref={ref}
          className="absolute"
          style={fit ? SAFE_AREA : { inset: 0 }}
        >
          {size.width > 0 && (
            <TypewriterContext value>
              <ScreenContentLayers
                leaving={shown.leaving}
                screen={screen}
                contentType={shown.contentType}
                contentData={shown.contentData}
                contentKey={shown.contentKey}
                morphLines={shown.morphLines}
                containerWidth={size.width}
                containerHeight={size.height}
                isVisible={shown.isVisible}
                nextSlideData={shown.nextSlideData}
                styleRanges={frame.presentation.slideHighlights ?? []}
                share={shown.share}
                fitText={fit}
              />
            </TypewriterContext>
          )}
        </div>
      </div>
      {waitingVideo && <ViewerVideoNotice block={waitingVideo} />}
    </div>
  )
}
