import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { ENCODER_NAMES } from './encoderNames'
import { useStreamEngineStatus } from '../../hooks'
import type { StreamEngineStatus } from '../../types'
import { InlineDot } from '../stream-panel/InlineDot'

/** What the running relay or camera stream does, in a few words. */
function detailsOf(
  status: StreamEngineStatus,
  t: TFunction<'livestream'>,
): string[] {
  const input =
    status.source === 'obs-relay'
      ? t(
          status.receiving
            ? 'sourceStatus.receivingFromObs'
            : 'sourceStatus.waitingForObs',
        )
      : status.encoder && status.encoder !== 'copy'
        ? ENCODER_NAMES[status.encoder]
        : null
  return [
    input,
    t(status.youtube ? 'sourceStatus.toYouTubeAndWeb' : 'sourceStatus.webOnly'),
    status.restarts
      ? t('sourceStatus.restarts', { count: status.restarts })
      : null,
  ].filter((detail): detail is string => detail !== null)
}

/**
 * On the source's settings page while Church Hub's FFmpeg carries a stream
 * (OBS → Church Hub, Camera): what comes in and where it goes. The dot is
 * green only while it reaches YouTube too.
 */
export function StreamSourceStatus() {
  const { t } = useTranslation('livestream')
  const status = useStreamEngineStatus()
  if (!status?.running) return null
  return (
    <p className="text-sm text-fg-label" data-testid="stream-source-status">
      <InlineDot tone={status.receiving && status.youtube ? 'ok' : 'busy'} />
      {detailsOf(status, t).join(' · ')}
    </p>
  )
}
