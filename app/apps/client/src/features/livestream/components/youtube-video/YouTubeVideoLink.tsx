import { useTranslation } from 'react-i18next'

import { useBroadcastMessage } from '../../hooks'
import { LinkField } from '../stream-panel/LinkField'

/** The link to the video: a press copies the message that shares it. */
export function YouTubeVideoLink({
  url,
  describedBy,
}: {
  url: string
  describedBy: string | undefined
}) {
  const { t } = useTranslation('livestream')
  const { message, copyMessage } = useBroadcastMessage(url)
  return (
    <LinkField
      url={url}
      onCopy={copyMessage}
      copyLabel={t('broadcast.copyToClipboard')}
      tooltip={message}
      describedBy={describedBy}
      testId="broadcast-link"
    />
  )
}
