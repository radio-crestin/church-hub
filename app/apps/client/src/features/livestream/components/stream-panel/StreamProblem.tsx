import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ProblemOverlay } from './ProblemOverlay'
import { StreamStartError } from './StreamStartError'
import { useStreamEngineStatus, useStreaming } from '../../hooks'
import type { ObsProblem } from '../../types'
import { streamProblemMessage } from '../../utils/streamProblemMessage'
import { OpenStreamSourceButton } from '../OpenStreamSourceButton'

/** Put right on the Stream source page. */
const FIXED_IN_SETTINGS: ObsProblem['reason'][] = [
  'still-on-church-hub',
  'wrong-key',
]

/**
 * Why a start failed, why the stream stopped by itself, or what keeps OBS's
 * stream from coming in, also before the livestream is started. One that was
 * closed stays closed until it is over.
 */
export function StreamProblem() {
  const { t } = useTranslation('livestream')
  const { streamStartProgress } = useStreaming()
  const status = useStreamEngineStatus()
  const [closed, setClosed] = useState<string | null>(null)

  const problem = status?.problem ?? null
  const hasStopped = !!status && !status.running && !!status.error
  const current =
    problem || hasStopped ? JSON.stringify([problem, hasStopped]) : null
  useEffect(() => {
    if (!current) setClosed(null)
  }, [current])
  const close = () => setClosed(current)

  if (streamStartProgress?.step === 'error') {
    return <StreamStartError progress={streamStartProgress} onClose={close} />
  }
  if (!status || !current || current === closed) return null

  if (problem?.kind === 'obs') {
    return (
      <ProblemOverlay
        testId="stream-problem"
        reason={problem.reason}
        onClose={close}
        actions={
          FIXED_IN_SETTINGS.includes(problem.reason) && (
            <OpenStreamSourceButton label={t('stream.refused.open')} />
          )
        }
      >
        {t(`problem.obs.${problem.reason}`, {
          source: t(
            `sourceSettings.source.${status.source ?? status.configuredSource}.title`,
          ),
        })}
      </ProblemOverlay>
    )
  }
  if (!hasStopped) return null
  return (
    <ProblemOverlay
      testId="stream-stopped"
      onClose={close}
      actions={<OpenStreamSourceButton label={t('stream.refused.open')} />}
    >
      {problem
        ? t('sourceStatus.stopped', {
            reason: streamProblemMessage(problem, t),
          })
        : t('sourceStatus.stoppedByError')}
    </ProblemOverlay>
  )
}
