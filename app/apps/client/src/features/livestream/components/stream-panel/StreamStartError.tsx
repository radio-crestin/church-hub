import type { TFunction } from 'i18next'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { RowIconButton } from './RowIconButton'
import { SOURCE_ROW_CONTENT, SOURCE_ROW_HEIGHT } from './sourceRowContent'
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
}: {
  progress: StreamStartProgress
}) {
  const { t } = useTranslation('livestream')
  const { start, clearStreamStartProgress } = useStreaming()
  const refused = errorCode && REFUSED[errorCode]

  const retry = () => {
    clearStreamStartProgress()
    start()
  }

  return (
    <div
      className={`${SOURCE_ROW_CONTENT} ${SOURCE_ROW_HEIGHT.both}`}
      data-testid="stream-start-error"
    >
      <p
        role="alert"
        className="min-w-0 flex-1 font-medium text-fg @max-xl:basis-[calc(100%-3.5rem)]"
      >
        {refused
          ? t(refused)
          : problem
            ? streamProblemMessage(problem, t)
            : streamStartError(error, t)}
      </p>
      <div className="flex flex-wrap gap-2 @max-xl:order-last @max-xl:basis-full">
        {!refused && (
          <Button variant="outline" size="sm" onClick={retry}>
            {t('errors.retry')}
          </Button>
        )}
        {(refused || problem) && (
          <OpenStreamSourceButton label={t('stream.refused.open')} />
        )}
      </div>
      <RowIconButton
        icon={X}
        label={t('errors.dismiss')}
        onClick={clearStreamStartProgress}
      />
    </div>
  )
}
