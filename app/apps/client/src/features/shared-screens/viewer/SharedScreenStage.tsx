import { useEffect, useRef, useState } from 'react'

import { CrossfadeScreenBackground } from '~/features/presentation/components/rendering/CrossfadeScreenBackground'
import { ScreenContentLayers } from '~/features/presentation/components/rendering/ScreenContentLayers'
import { TypewriterContext } from '~/features/presentation/components/rendering/TypewriterContext'
import { backgroundTransition } from '~/features/presentation/components/rendering/utils/backgroundTransition'
import { usePresentationContent } from '~/features/presentation/hooks/usePresentationContent'
import type { ViewerFrame } from './toFrame'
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
}

/**
 * The shared screen, drawn here exactly as the projector draws it (the
 * same presentation pipeline: usePresentationContent, its layers, its
 * background and transitions, the live screen share over them), as large
 * as the window allows at the screen's proportions, centred on black.
 */
export function SharedScreenStage({
  frame,
  videoBlock,
}: SharedScreenStageProps) {
  const { ref, size } = useBoxSize()
  const shown = usePresentationContent({
    screen: frame.screen,
    obsSceneName: frame.obsScene,
  })
  const screen = shown.screen ?? frame.screen
  const ratio = frame.screen.width / frame.screen.height
  // The share's frames haven't come: the slide before it stays, and why.
  const waitingVideo = shown.share && !shown.share.shown ? videoBlock : null

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black">
      <div
        ref={ref}
        data-testid="shared-screen-stage"
        className="relative overflow-hidden"
        style={{
          aspectRatio: `${frame.screen.width} / ${frame.screen.height}`,
          width: `min(100vw, calc(100dvh * ${ratio}))`,
        }}
      >
        <CrossfadeScreenBackground
          {...backgroundTransition({
            screen,
            contentType: shown.contentType,
            contentData: shown.contentData,
            leaving: shown.leaving,
          })}
        />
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
            />
          </TypewriterContext>
        )}
      </div>
      {waitingVideo && <ViewerVideoNotice block={waitingVideo} />}
    </div>
  )
}
