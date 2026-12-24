import { useEffect, useRef, useState } from 'react'

import { CrossfadeScreenBackground } from './rendering/CrossfadeScreenBackground'
import { ScreenBackground } from './rendering/ScreenBackground'
import { ScreenContentLayers } from './rendering/ScreenContentLayers'
import type { ContentData, NextSlideData } from './rendering/types'
import { backgroundTransition } from './rendering/utils/backgroundTransition'
import type { ShownContent } from '../hooks/useContentTypeHandoff'
import type { ShareOnScreen } from '../hooks/useShareOnScreen'
import type {
  ClockOverride,
  ContentType,
  ScreenBackgroundConfig,
  ScreenWithConfigs,
  TextStyleRange,
} from '../types'

/** What a preview draws instead of the background when it is hidden. */
const HIDDEN_BACKGROUND: ScreenBackgroundConfig = {
  type: 'color',
  color: '#000000',
  opacity: 1,
}

interface ScreenPreviewProps {
  screen: ScreenWithConfigs
  contentType: ContentType
  contentData: ContentData
  contentKey?: string
  /** Animate only the changed lines on a slide change (usePresentationContent) */
  morphLines?: boolean
  isVisible?: boolean
  /** The previous content type's content, fading out (useContentTypeHandoff) */
  leaving?: ShownContent<ContentData, NextSlideData | undefined> | null
  /** The live screen share, for a preview of the live screen (usePresentationContent) */
  share?: ShareOnScreen | null
  styleRanges?: TextStyleRange[]
  /** Stage editor: make the main lyrics element editable in place */
  editableMainText?: boolean
  /** Placeholder shown on an empty editable slide */
  editPlaceholder?: string
  /** Called with the edited plain text (newline-separated lines) */
  onMainTextEdit?: (plainText: string) => void
  /** Bumped when the slide's text is rewritten from outside the editor. */
  textVersion?: number
  /** Control Room: show this clock instead of the screen's (see ScreenContent) */
  clockOverride?: ClockOverride
  /** false shows a still frame of a video background (e.g. slide thumbnails) */
  playVideo?: boolean
  /**
   * A small picture of a slide: its background, image or video, is a small
   * still (see ScreenBackground)
   */
  thumbnail?: boolean
  /**
   * Plain black instead of the background, so the lyrics are easy to read in
   * an operator's preview. Never set for a projected screen.
   */
  hideBackground?: boolean
  /**
   * Dissolve into a new background as the projection does, for a preview of
   * the live screen; editors leave it off, so a change shows at once.
   */
  crossfadeBackground?: boolean
}

export function ScreenPreview({
  screen,
  contentType,
  contentData,
  contentKey,
  morphLines,
  isVisible = true,
  leaving,
  share,
  styleRanges,
  editableMainText,
  editPlaceholder,
  onMainTextEdit,
  textVersion,
  clockOverride,
  playVideo = true,
  thumbnail = false,
  hideBackground = false,
  crossfadeBackground = false,
}: ScreenPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [displaySize, setDisplaySize] = useState({ width: 400, height: 225 })

  // Calculate display size based on container dimensions
  useEffect(() => {
    const updateSize = () => {
      if (!containerRef.current) return
      const rect = containerRef.current.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setDisplaySize({ width: rect.width, height: rect.height })
      }
    }

    updateSize()

    // Use ResizeObserver for container changes
    if (containerRef.current) {
      const resizeObserver = new ResizeObserver(updateSize)
      resizeObserver.observe(containerRef.current)
      return () => resizeObserver.disconnect()
    }
  }, [])

  // Changes in step with the text (backgroundTransition)
  const transition = backgroundTransition({
    screen,
    contentType,
    contentData,
    leaving,
  })
  const background = hideBackground
    ? { ...transition, background: HIDDEN_BACKGROUND, exit: null }
    : transition

  return (
    <div ref={containerRef} className="absolute inset-0 overflow-hidden">
      {/* First, so the (positioned) content paints above it */}
      {crossfadeBackground ? (
        <CrossfadeScreenBackground {...background} playVideo={playVideo} />
      ) : (
        <ScreenBackground
          background={background.background}
          playVideo={playVideo}
          thumbnail={thumbnail}
        />
      )}
      <ScreenContentLayers
        leaving={leaving}
        share={share}
        screen={screen}
        contentType={contentType}
        contentData={contentData}
        contentKey={contentKey}
        morphLines={morphLines}
        containerWidth={displaySize.width}
        containerHeight={displaySize.height}
        isVisible={isVisible}
        styleRanges={styleRanges}
        editableMainText={editableMainText}
        editPlaceholder={editPlaceholder}
        onMainTextEdit={onMainTextEdit}
        textVersion={textVersion}
        clockOverride={clockOverride}
      />
    </div>
  )
}
