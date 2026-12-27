import { useNavigate } from '@tanstack/react-router'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { BroadcastLink } from './youtube-video/BroadcastLink'
import { YouTubeVideoCard } from './youtube-video/YouTubeVideoCard'
import { Button } from '../../../ui/button/Button'
import { useStreaming } from '../hooks'
import type { StreamStartProgress } from '../types'
import { streamProblemMessage } from '../utils/streamProblemMessage'
import { youTubeVideoUrl } from '../utils/youTubeVideoUrl'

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

function StreamStartProgressUI({
  progress,
  t,
  onRetry,
  onDismiss,
}: {
  progress: StreamStartProgress
  t: TFunction<'livestream'>
  onRetry?: () => void
  onDismiss?: () => void
}) {
  if (progress.step === 'error') {
    const refused = progress.errorCode && REFUSED[progress.errorCode]
    const { problem } = progress
    const message = problem
      ? streamProblemMessage(problem, t)
      : streamStartError(progress.error, t)
    return (
      <div
        className="rounded-xl border border-line bg-panel p-4"
        data-testid="stream-start-error"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span role="alert" className="text-sm font-medium text-fg">
            {refused ? t(refused) : message}
          </span>
          <div className="flex flex-wrap gap-2">
            {!refused && onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                {t('errors.retry')}
              </Button>
            )}
            {(refused || problem) && (
              <OpenStreamSourceButton label={t('stream.refused.open')} />
            )}
            {onDismiss && (
              <Button variant="ghost" size="sm" onClick={onDismiss}>
                {t('errors.dismiss')}
              </Button>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (progress.step === 'completed') {
    return null
  }

  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-fg-body">
            {t(`stream.progress.${progress.step}`)}
          </span>
          <span className="text-xs text-fg-hint tabular-nums">
            {progress.progress}%
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-field">
          <div
            className="h-full bg-primary transition-[width] duration-300"
            style={{ width: `${progress.progress}%` }}
          />
        </div>
        {progress.secondsLeft !== undefined && (
          <p
            className="text-xs text-fg-hint tabular-nums"
            data-testid="stream-start-countdown"
          >
            {t('stream.progress.startsIn', { seconds: progress.secondsLeft })}
          </p>
        )}
        {progress.broadcastId && (
          <BroadcastLink
            url={youTubeVideoUrl(progress.broadcastId)}
            isReady={false}
          />
        )}
      </div>
    </div>
  )
}

/** To the Stream source page, where OBS is set up or given back its own. */
function OpenStreamSourceButton({ label }: { label: string }) {
  const navigate = useNavigate()
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => navigate({ to: '/settings/livestream/source' })}
    >
      {label}
    </Button>
  )
}

export function BroadcastInfo() {
  const { t } = useTranslation('livestream')
  const {
    activeBroadcast,
    videoStatus,
    isLoadingBroadcast,
    isStopping,
    streamStartProgress,
    clearStreamStartProgress,
    start,
  } = useStreaming()

  const handleRetry = () => {
    clearStreamStartProgress()
    start()
  }

  // Show progress during stream start
  if (streamStartProgress && streamStartProgress.step !== 'completed') {
    return (
      <StreamStartProgressUI
        progress={streamStartProgress}
        t={t}
        onRetry={handleRetry}
        onDismiss={clearStreamStartProgress}
      />
    )
  }

  if (isLoadingBroadcast) {
    return (
      <div className="rounded-xl border border-line bg-panel p-4">
        <p className="text-sm text-fg-hint">{t('broadcast.loading')}</p>
      </div>
    )
  }

  if (!activeBroadcast || !videoStatus || isStopping) {
    return null
  }

  return <YouTubeVideoCard broadcast={activeBroadcast} status={videoStatus} />
}
