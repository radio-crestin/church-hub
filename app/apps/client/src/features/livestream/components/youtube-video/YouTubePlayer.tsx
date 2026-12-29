import { ExternalLink } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useYouTubeVideo } from './useYouTubeVideo'
import { StudioIcon } from './videoIcons'
import { YouTubeVideoStatus } from './YouTubeVideoStatus'
import { openExternalUrl } from '../../utils/openInBrowser'
import { PanelIconButton } from '../stream-panel/PanelIconButton'
import { type PlayerProps, PlayerView } from '../stream-panel/PlayerView'
import { ShareMessage } from '../stream-panel/ShareMessage'

/**
 * The livestream on YouTube: what YouTube says of the video, and the message
 * with its link, marked while viewers can't watch it yet.
 */
export function YouTubePlayer(props: PlayerProps) {
  const { t } = useTranslation('livestream')
  const { state, video } = useYouTubeVideo()
  const notReadyId = useId()
  const isComing = state !== 'not-connected' && state !== 'web-only'
  // One YouTube ended never gets ready.
  const notReady = !!video && !video.isReady && state !== 'ended'

  const noLink = () => {
    if (!isComing) return t('broadcast.noLink')
    return state === 'waiting' || state === 'loading'
      ? t('broadcast.linkComing')
      : t('broadcast.linkAfterStart')
  }

  return (
    <PlayerView
      {...props}
      testId="youtube-player"
      status={
        <>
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
        </>
      }
      actions={
        <>
          <PanelIconButton
            icon={ExternalLink}
            label={t('broadcast.openOnYouTube')}
            onClick={video ? () => openExternalUrl(video.url) : undefined}
          />
          <PanelIconButton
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
      <ShareMessage
        url={video?.url ?? null}
        noLink={{ words: noLink(), isComing }}
        describedBy={notReady ? notReadyId : undefined}
      />
    </PlayerView>
  )
}
