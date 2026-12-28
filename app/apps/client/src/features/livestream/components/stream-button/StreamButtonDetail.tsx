import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import type { StreamState } from './streamState'
import type { StreamStartProgress, YouTubeVideoState } from '../../types'

/** A running livestream in words: "Live" only once viewers see it. */
function liveDetail(
  videoState: YouTubeVideoState | undefined,
  t: TFunction<'livestream'>,
) {
  switch (videoState) {
    case undefined:
    case 'live':
      return t('stream.isLive')
    case 'waiting':
    case 'needs-go-live':
      return t('stream.notLiveYet')
    case 'unknown':
      return t('stream.checkingYouTube')
    default:
      return t('stream.notStreaming')
  }
}

/**
 * The line under the button's name: what the livestream does now, or what it
 * waits for. A start shows its steps, its countdown and how far it is. It has
 * room for two lines, so the icon and the name above it stay put.
 */
export function StreamButtonDetail({
  id,
  state,
  isLocked,
  videoState,
  progress,
}: {
  id: string
  state: StreamState
  isLocked: boolean
  videoState: YouTubeVideoState | undefined
  progress: StreamStartProgress | null
}) {
  const { t } = useTranslation('livestream')
  const seconds = progress?.secondsLeft
  const words = (() => {
    if (isLocked) return t('stream.connectRequired')
    if (state === 'live') return liveDetail(videoState, t)
    if (state === 'stopping') return t('stream.stoppingHint')
    if (state === 'idle') return t('stream.notStreaming')
    if (seconds !== undefined) return t('stream.progress.startsIn', { seconds })
    return t(`stream.progress.${progress?.step ?? 'creating_broadcast'}`)
  })()

  return (
    <>
      <span
        id={id}
        data-testid={
          state === 'starting' && seconds !== undefined
            ? 'stream-start-countdown'
            : 'stream-button-detail'
        }
        className="mt-1 h-10 text-sm font-medium tabular-nums lg:h-12 lg:text-base"
      >
        {words}
      </span>
      {state === 'starting' && (
        <span
          className="absolute inset-x-0 bottom-0 h-1.5 bg-white/30"
          aria-hidden
        >
          <span
            className="block h-full bg-white transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${progress?.progress ?? 0}%` }}
          />
        </span>
      )}
    </>
  )
}
