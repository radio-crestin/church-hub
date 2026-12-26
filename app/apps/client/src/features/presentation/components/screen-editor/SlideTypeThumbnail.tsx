import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsNearView } from '~/hooks/useIsNearView'
import { isSameSlide } from './isSameSlide'
import { sampleContent, sampleContentData } from './sampleContent'
import type { ContentType, ScreenWithConfigs } from '../../types'
import { ScreenPreview } from '../ScreenPreview'

interface SlideTypeThumbnailProps {
  screen: ScreenWithConfigs
  contentType: ContentType
}

/**
 * One slide type drawn with the theme and a sample, once the strip scrolls it
 * into view, and redrawn only when something it is drawn with changed:
 * fitting its text is the slow part of an edit, and an edit mostly touches
 * one slide of the strip.
 */
export const SlideTypeThumbnail = memo(function SlideTypeThumbnail({
  screen,
  contentType,
}: SlideTypeThumbnailProps) {
  const { t } = useTranslation('presentation')
  const [frameRef, isNear] = useIsNearView<HTMLSpanElement>('200px')
  const contentData = useMemo(
    () => sampleContentData(contentType, sampleContent(t)),
    [contentType, t],
  )

  return (
    <span ref={frameRef} className="absolute inset-0">
      {isNear && (
        <ScreenPreview
          screen={screen}
          contentType={contentType}
          contentData={contentData}
          contentKey={`strip-${contentType}`}
          thumbnail
        />
      )}
    </span>
  )
}, isSameSlide)
