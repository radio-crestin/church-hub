import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { ProblemOverlay } from './ProblemOverlay'
import { Button } from '../../../../ui/button/Button'
import { useStreaming } from '../../hooks'
import type { StreamStartProgress } from '../../types'
import { streamProblemMessage } from '../../utils/streamProblemMessage'
import { OpenStreamSourceButton } from '../OpenStreamSourceButton'

/** A refused start: what it says, OBS sending somewhere the source does not. */
const REFUSED = {
  'obs-not-on-church-hub': 'stream.refused.notOnChurchHub',
  'obs-still-on-church-hub': 'stream.refused.stillOnChurchHub',
} as const

function streamStartError(
  error: string | undefined,
  t: TFunction<'livestream'>,
) {
  switch (error) {
    case 'Please connect to OBS first':
    case 'OBS is not connected':
    case 'Not connected to OBS':
      return t('errors.obsNotConnected')
    case 'Failed to start OBS':
      return t('errors.obsConnectionFailed')
    case 'Failed to start stream':
      return t('errors.startStreamFailed')
    default:
      return error || t('errors.startStreamFailed')
  }
}

/** Why the livestream didn't start, and what to do about it. */
export function StreamStartError({
  progress: { error, errorCode, problem },
  onClose,
}: {
  progress: StreamStartProgress
  /** After it is closed: the same words don't come back as the stream's own. */
  onClose: () => void
}) {
  const { t } = useTranslation('livestream')
  const { start, clearStreamStartProgress } = useStreaming()
  const refused = errorCode && REFUSED[errorCode]

  const retry = () => {
    clearStreamStartProgress()
    start()
  }

  const dismiss = () => {
    clearStreamStartProgress()
    onClose()
  }

  return (
    <ProblemOverlay
      testId="stream-start-error"
      onClose={dismiss}
      actions={
        <>
          {!refused && (
            <Button type="button" variant="outline" size="sm" onClick={retry}>
              {t('errors.retry')}
            </Button>
          )}
          {(refused || problem) && (
            <OpenStreamSourceButton label={t('stream.refused.open')} />
          )}
        </>
      }
    >
      {refused
        ? t(refused)
        : problem
          ? streamProblemMessage(problem, t)
          : streamStartError(error, t)}
    </ProblemOverlay>
  )
}
