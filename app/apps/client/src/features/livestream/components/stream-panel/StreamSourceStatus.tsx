import type { TFunction } from 'i18next'
import { Cable } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { InlineDot } from './InlineDot'
import { StreamProblemRow } from './StreamProblemRow'
import { SOURCE_ROW_CONTENT, SOURCE_ROW_HEIGHT } from './sourceRowContent'
import { useStreamEngineStatus, useStreamSourceConfig } from '../../hooks'
import type { StreamEngineStatus } from '../../types'
import { streamProblemMessage } from '../../utils/streamProblemMessage'
import { ENCODER_NAMES } from '../stream-source/encoderNames'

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
 * The stream's source and, when Church Hub's FFmpeg
 * carries it (OBS → Church Hub, Camera), what comes in and where it goes; the
 * dot is green only while it reaches YouTube too. The details wrap as one line
 * of text, each "·" kept with the words before it. What keeps OBS's stream from
 * coming in takes their place, also before the livestream is started.
 */
export function StreamSourceStatus() {
  const { t } = useTranslation('livestream')
  const status = useStreamEngineStatus()
  const { config } = useStreamSourceConfig()
  const details = status ? detailsOf(status, t) : []
  const source = status?.source ?? status?.configuredSource ?? config?.source
  // Its place is kept while the source is read.
  if (!source)
    return <div className={`${SOURCE_ROW_CONTENT} ${SOURCE_ROW_HEIGHT.own}`} />
  const obsProblem = status?.problem?.kind === 'obs' ? status.problem : null

  return (
    <div
      className={`${SOURCE_ROW_CONTENT} ${obsProblem ? SOURCE_ROW_HEIGHT.bothWhenStacked : SOURCE_ROW_HEIGHT.own}`}
      data-testid="stream-source-status"
      data-source={source}
      data-receiving={status?.receiving ?? false}
      data-youtube={status?.youtube ?? false}
    >
      {obsProblem ? (
        <StreamProblemRow problem={obsProblem} source={source} />
      ) : (
        <div className="flex min-w-0 items-center gap-2.5">
          <Cable className="size-4 shrink-0 text-fg-hint" aria-hidden />
          <p className="min-w-0 text-fg-label">
            <span className="font-medium text-fg">
              {t(`sourceSettings.source.${source}.title`)}
            </span>
            {status?.running && (
              <>
                {' · '}
                <InlineDot
                  tone={status.receiving && status.youtube ? 'ok' : 'busy'}
                />
              </>
            )}
            {details
              .map((detail, i) =>
                i === 0 && status?.running ? detail : `\u00a0· ${detail}`,
              )
              .join('')}
          </p>
        </div>
      )}
    </div>
  )
}
