import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import { StreamProblemRow } from './StreamProblemRow'
import { ENCODER_NAMES } from './stream-source/encoderNames'
import { useStreamEngineStatus } from '../hooks'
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
 * On the Live Stream page, when Church Hub's FFmpeg carries the stream
 * (OBS → Church Hub, Camera): what comes in and where it goes. The dot is
 * green only while it reaches YouTube too. The details wrap as one line of
 * text, each "·" kept with the words before it. Under them, what keeps
 * OBS's stream from coming in and what to do, also before the livestream is
 * started.
 */
export function StreamSourceStatus() {
  const { t } = useTranslation('livestream')
  const status = useStreamEngineStatus()
  const details = status ? detailsOf(status, t) : []
  const source = status?.source ?? status?.configuredSource
  if (!status || !source || (details.length === 0 && !status.problem))
    return null

  return (
    <div
      className="flex flex-col gap-1 rounded-xl border border-line bg-panel px-4 py-2.5 text-sm"
      data-testid="stream-source-status"
      data-source={source}
      data-receiving={status.receiving}
      data-youtube={status.youtube}
    >
      <div className="flex items-start gap-2">
        {status.running && (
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
            {details.map((detail) => `\u00a0· ${detail}`).join('')}
          </span>
        </p>
      </div>
      {status.problem?.kind === 'obs' && (
        <StreamProblemRow problem={status.problem} source={source} />
      )}
    </div>
  )
}
