import { useTranslation } from 'react-i18next'

import { usePreviewScreen } from '~/features/presentation'
import { ScreenPreview } from '~/features/presentation/components/ScreenPreview'
import {
  sampleContent,
  sampleContentData,
} from '~/features/presentation/components/screen-editor/sampleContent'
import { serverNow } from '~/features/presentation/socket/serverClock'
import { goalMoment } from '../../../../../server/src/service/countdown/goalMoment'
import type { CountdownConfig, ShownCountdown } from '../types'

interface CountdownPreviewProps {
  config: CountdownConfig
}

/** The time left of one whose time is not ahead (its day is to come): 09:42. */
const SAMPLE_MS = (9 * 60 + 42) * 1000

/** What the preview counts: what the screens would, shown now. */
function previewCountdown(config: CountdownConfig): ShownCountdown {
  const now = serverNow()
  const endsAt = goalMoment(config, now)
  const standsStill = endsAt > now ? null : SAMPLE_MS
  return {
    itemId: null,
    config,
    endsAt,
    pausedMs:
      config.until === 'minutes' ? config.minutes * 60_000 : standsStill,
    ended: null,
  }
}

/**
 * A countdown as the church's screen will show it, in its own design: alone,
 * or over a verse.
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
            countdown: previewCountdown(config),
          }}
          contentKey={`countdown-preview-${contentType}`}
          thumbnail
        />
      )}
    </div>
  )
}
