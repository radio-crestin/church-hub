import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CrossfadeScreenBackground } from '~/features/presentation/components/rendering/CrossfadeScreenBackground'
import { ScreenContentLayers } from '~/features/presentation/components/rendering/ScreenContentLayers'
import { TypewriterContext } from '~/features/presentation/components/rendering/TypewriterContext'
import { backgroundTransition } from '~/features/presentation/components/rendering/utils/backgroundTransition'
import { usePresentationContent } from '~/features/presentation/hooks/usePresentationContent'
import type { ViewerFrame } from './toFrame'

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

/**
 * The shared screen, drawn here exactly as the projector draws it (the
 * same presentation pipeline: usePresentationContent, its layers, its
 * background and transitions), as large as the window allows at the
 * screen's proportions, centred on black.
 */
export function SharedScreenStage({ frame }: { frame: ViewerFrame }) {
  const { t } = useTranslation('publicApp')
  const { ref, size } = useBoxSize()
  const shown = usePresentationContent({
    screen: frame.screen,
    obsSceneName: frame.obsScene,
  })
  const screen = shown.screen ?? frame.screen
  const ratio = frame.screen.width / frame.screen.height
  // A native screen capture can't be drawn from state; the low-latency
  // stream of feat/screen-share-native-fast plugs in here once it lands.
  const isScreenCapture =
    frame.presentation.temporaryContent?.type === 'screen_share'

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
        {size.width > 0 && !isScreenCapture && (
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
            />
          </TypewriterContext>
        )}
        {isScreenCapture && (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/80">
            {t('watch.screenShare')}
          </p>
        )}
      </div>
    </div>
  )
}
