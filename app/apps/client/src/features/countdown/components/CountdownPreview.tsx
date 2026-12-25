import { useTranslation } from 'react-i18next'

import { usePreviewScreen } from '~/features/presentation'
import { ScreenPreview } from '~/features/presentation/components/ScreenPreview'
import {
  sampleContent,
  sampleContentData,
} from '~/features/presentation/components/screen-editor/sampleContent'
import type { CountdownConfig } from '../types'

interface CountdownPreviewProps {
  config: CountdownConfig
}

/** A time that reads well while nothing counts yet: 09:42. */
const SAMPLE_MS = (9 * 60 + 42) * 1000

/**
 * A countdown as the church's screen will show it, in its own design: alone,
 * or over a verse. Its time stands still.
 */
export function CountdownPreview({ config }: CountdownPreviewProps) {
  const { t } = useTranslation('countdown')
  const { t: tPresentation } = useTranslation('presentation')
  const { screen } = usePreviewScreen()
  const contentType =
    config.display === 'over' ? 'bible_passage' : 'announcement'
  const slide =
    config.display === 'over'
      ? sampleContentData(contentType, sampleContent(tPresentation))
      : { mainText: '' }

  return (
    <div
      role="img"
      aria-label={t('preview')}
      data-testid="countdown-preview"
      className="relative aspect-video w-full overflow-hidden rounded-lg bg-black"
    >
      {screen && (
        <ScreenPreview
          screen={screen}
          contentType={contentType}
          contentData={{
            ...slide,
            countdown: {
              itemId: null,
              config,
              endsAt: 0,
              pausedMs:
                config.until === 'minutes'
                  ? config.minutes * 60_000
                  : SAMPLE_MS,
              ended: null,
            },
          }}
          contentKey={`countdown-preview-${contentType}`}
          thumbnail
        />
      )}
    </div>
  )
}
