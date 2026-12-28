import { ExternalLink } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useYouTubeVideo } from './useYouTubeVideo'
import { StudioIcon, YouTubeIcon } from './videoIcons'
import { YouTubeVideoLink } from './YouTubeVideoLink'
import { YouTubeVideoStatus } from './YouTubeVideoStatus'
import { openExternalUrl } from '../../utils/openInBrowser'
import { LinkFieldPlaceholder } from '../stream-panel/LinkFieldPlaceholder'
import { RowIconButton } from '../stream-panel/RowIconButton'
import { StreamPanelRow } from '../stream-panel/StreamPanelRow'

/**
 * The livestream on YouTube, always there: what YouTube says of the video, and
 * the link to share, marked while viewers can't watch it yet. Without a link
 * it says what the link waits for.
 */
export function YouTubeRow() {
  const { t } = useTranslation('livestream')
  const { state, video } = useYouTubeVideo()
  const notReadyId = useId()
  const isComing = state !== 'not-connected' && state !== 'web-only'

  // One YouTube ended never gets ready.
  const notReady = !!video && !video.isReady && state !== 'ended'

  const placeholder = () => {
    if (!isComing) return t('broadcast.noLink')
    return state === 'waiting' || state === 'loading'
      ? t('broadcast.linkComing')
      : t('broadcast.linkAfterStart')
  }

  return (
    <StreamPanelRow
      icon={YouTubeIcon}
      name="YouTube"
      testId="youtube-row"
      aside={
        <>
          {video ? (
            <YouTubeVideoLink
              url={video.url}
              describedBy={notReady ? notReadyId : undefined}
            />
          ) : (
            <LinkFieldPlaceholder isComing={isComing}>
              {placeholder()}
            </LinkFieldPlaceholder>
          )}
          <RowIconButton
            icon={ExternalLink}
            label={t('broadcast.openOnYouTube')}
            onClick={video ? () => openExternalUrl(video.url) : undefined}
          />
          <RowIconButton
            icon={StudioIcon}
            label={t('broadcast.openStudio')}
            onClick={
              video
                ? () =>
                    openExternalUrl(
                      `https://studio.youtube.com/video/${video.id}/livestreaming`,
                    )
                : undefined
            }
          />
        </>
      }
    >
      <YouTubeVideoStatus state={state} />
      {notReady && (
        <>
          {' · '}
          <span
            id={notReadyId}
            data-testid="broadcast-link-not-ready"
            className="whitespace-nowrap font-medium text-fg"
          >
            {t('broadcast.linkNotReady')}
          </span>
        </>
      )}
    </StreamPanelRow>
  )
}
