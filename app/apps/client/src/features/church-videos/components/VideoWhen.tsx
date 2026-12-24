import { useTranslation } from 'react-i18next'

import { useMinuteClock } from '~/features/mixing/hooks/useMinuteClock'
import { formatRelativeTime } from '~/features/sync/utils/formatRelativeTime'
import type { ListedVideo } from '../types'
import { formatDay } from '../utils/videoTimes'

/** "Started 12 minutes ago", counting on while the page stays open. */
function StartedAgo({ at }: { at: number }) {
  const { t, i18n } = useTranslation('videos')
  useMinuteClock()
  return t('started', { when: formatRelativeTime(at, i18n.language) })
}

/** When a video is from: how long ago it started while it runs, else its day. */
export function VideoWhen({ video }: { video: ListedVideo }) {
  const { i18n } = useTranslation('videos')
  return (
    <time dateTime={new Date(video.startedAt).toISOString()}>
      {video.endedAt === null ? (
        <StartedAgo at={video.startedAt} />
      ) : (
        formatDay(video.startedAt, i18n.language)
      )}
    </time>
  )
}
