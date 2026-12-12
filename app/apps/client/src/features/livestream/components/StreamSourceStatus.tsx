import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import { ENCODER_NAMES } from './stream-source/encoderNames'
import { useStreamEngineStatus } from '../hooks'
import type { StreamEngineStatus } from '../types'

/** What the running relay or camera stream does, in a few words. */
function detailsOf(
  status: StreamEngineStatus,
  t: (key: string, options?: Record<string, unknown>) => string,
): string[] {
  if (!status.running) {
    return status.error
      ? [t('sourceStatus.stopped', { error: status.error })]
      : []
  }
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
 * On the Live Stream page, when Church Hub's FFmpeg carries the stream
 * (OBS → Church Hub, Camera): what comes in and where it goes.
 */
export function StreamSourceStatus() {
  const { t } = useTranslation('livestream')
  const status = useStreamEngineStatus()
  const details = status ? detailsOf(status, t) : []
  if (!status?.source || details.length === 0) return null

  return (
    <div
      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-panel px-4 py-2.5 text-sm"
      data-testid="stream-source-status"
      data-source={status.source}
      data-receiving={status.receiving}
      data-youtube={status.youtube}
    >
      {status.running && (
        <SettingsStatusDot tone={status.receiving ? 'ok' : 'busy'} />
      )}
      <span className="font-medium text-fg">
        {t(`sourceSettings.source.${status.source}.title`)}
      </span>
      {details.map((detail) => (
        <span key={detail} className="text-fg-label">
          · {detail}
        </span>
      ))}
    </div>
  )
}
