import { useEffect } from 'react'

import { usePresentationContent } from '../../hooks/usePresentationContent'
import type { ContentType, ScreenWithConfigs } from '../../types'
import type { QuickScreenEditRequest } from '../types'

interface FindShownSlideProps {
  screen: ScreenWithConfigs
  obsSceneName: string | undefined
  previewContent: QuickScreenEditRequest['previewContent']
  onFound: (contentType: ContentType) => void
}

/**
 * Finds the slide type the screen shows now, as the previews do. Mounted once
 * the theme has loaded: a song's first and last slides depend on it.
 */
export function FindShownSlide({
  screen,
  obsSceneName,
  previewContent,
  onFound,
}: FindShownSlideProps) {
  const { contentType, isDrawing, share } = usePresentationContent({
    screen,
    obsSceneName,
    previewContent,
    includeNextSlide: false,
  })
  const shown = share?.shown ? 'screen_share' : contentType

  useEffect(() => {
    if (!isDrawing) onFound(shown)
  }, [isDrawing, shown, onFound])
  return null
}
