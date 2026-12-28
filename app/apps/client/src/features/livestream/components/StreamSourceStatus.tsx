import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import { StreamProblemRow } from './StreamProblemRow'
import { ENCODER_NAMES } from './stream-source/encoderNames'
import { STREAM_STRIP } from './streamStrip'
import { useStreamEngineStatus, useStreamSourceConfig } from '../hooks'
import type { StreamEngineStatus } from '../types'
import { streamProblemMessage } from '../utils/streamProblemMessage'

/** What the running relay or camera stream does, in a few words. */
function detailsOf(
  status: StreamEngineStatus,
  t: TFunction<'livestream'>,
): string[] {
  if (!status.running) {
    if (!status.error) return []
    return [
      status.problem?.kind === 'capture'
        ? t('sourceStatus.stopped', {
            reason: streamProblemMessage(status.problem, t),
          })
        : t('sourceStatus.stoppedByError'),
    ]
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
 * On the Live Stream page: the stream's source and, when Church Hub's FFmpeg
 * carries it (OBS → Church Hub, Camera), what comes in and where it goes; the
 * dot is green only while it reaches YouTube too. The details wrap as one line
 * of text, each "·" kept with the words before it. While nothing runs it says
 * what the source does, and what keeps OBS's stream from coming in.
 */
export function StreamSourceStatus() {
  const { t } = useTranslation('livestream')
  const status = useStreamEngineStatus()
  const { config } = useStreamSourceConfig()
  const details = status ? detailsOf(status, t) : []
  const source = status?.source ?? status?.configuredSource ?? config?.source
  // Its place is kept while the source is read.
  if (!source) return <div className={STREAM_STRIP} />

  return (
    <div
      className={`${STREAM_STRIP} text-sm`}
      data-testid="stream-source-status"
      data-source={source}
      data-receiving={status?.receiving ?? false}
      data-youtube={status?.youtube ?? false}
    >
      {status?.problem?.kind === 'obs' ? (
        <StreamProblemRow problem={status.problem} source={source} />
      ) : (
        <div className="flex min-w-0 items-start gap-2">
          {status?.running && (
            <span className="flex h-5 items-center">
              <SettingsStatusDot
                tone={status.receiving && status.youtube ? 'ok' : 'busy'}
              />
            </span>
          )}
          <p className="min-w-0">
            <span className="font-medium text-fg">
              {t(`sourceSettings.source.${source}.title`)}
            </span>
            <span className="text-fg-label">
              {(details.length > 0
                ? details
                : [t(`sourceSettings.source.${source}.caption`)]
              )
                .map((detail) => `\u00a0· ${detail}`)
                .join('')}
            </span>
          </p>
        </div>
      )}
    </div>
  )
}
