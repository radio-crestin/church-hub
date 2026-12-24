import { useTranslation } from 'react-i18next'

import { formatRelativeTime } from '~/features/sync/utils/formatRelativeTime'
import type { ListedVideo } from '../types'
import { formatDay } from '../utils/videoTimes'

/** When a video is from: "Started 12 minutes ago" while it runs, else its day. */
export function VideoWhen({ video }: { video: ListedVideo }) {
  const { t, i18n } = useTranslation('videos')
  return (
    <time dateTime={new Date(video.startedAt).toISOString()}>
      {video.endedAt === null
        ? t('started', {
            when: formatRelativeTime(video.startedAt, i18n.language),
          })
        : formatDay(video.startedAt, i18n.language)}
    </time>
  )
}
