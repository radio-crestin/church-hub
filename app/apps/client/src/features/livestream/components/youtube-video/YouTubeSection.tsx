import { useTranslation } from 'react-i18next'

import { useYouTubeSection } from './useYouTubeSection'
import { StudioIcon, YouTubeIcon } from './videoIcons'
import { YouTubeLinkPlaceholder } from './YouTubeLinkPlaceholder'
import { YouTubeVideoLink } from './YouTubeVideoLink'
import { YouTubeVideoStatusLine } from './YouTubeVideoStatusLine'
import { Button } from '../../../../ui/button/Button'
import { openExternalUrl } from '../../utils/openInBrowser'

/**
 * The livestream on YouTube, always on the page and always as tall as the
 * button: what YouTube says of the video, and the
 * link to share, or what the link waits for.
 */
export function YouTubeSection() {
  const { t } = useTranslation('livestream')
  const { state, video } = useYouTubeSection()

  return (
    <section
      aria-label="YouTube"
      data-testid="youtube-section"
      className="flex h-52 min-w-0 flex-col @2xl:flex-1 gap-3 rounded-xl border border-line bg-panel p-4 xl:h-44"
    >
      <div className="min-h-0 flex-1">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-fg">YouTube</h2>
          <div className="-my-1.5 flex gap-2">
            <Button
              aria-label={t('broadcast.openOnYouTube')}
              variant="ghost"
              size="icon"
              disabled={!video}
              onClick={() => video && openExternalUrl(video.url)}
              className="text-fg-label hover:text-fg"
            >
              <YouTubeIcon className="w-4 h-4" />
            </Button>
            <Button
              aria-label={t('broadcast.openStudio')}
              variant="ghost"
              size="icon"
              disabled={!video}
              onClick={() =>
                video &&
                openExternalUrl(
                  `https://studio.youtube.com/video/${video.id}/livestreaming`,
                )
              }
              className="text-fg-label hover:text-fg"
            >
              <StudioIcon className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <YouTubeVideoStatusLine state={state} />
      </div>
      {video ? (
        <YouTubeVideoLink url={video.url} isReady={video.isReady} />
      ) : (
        <YouTubeLinkPlaceholder state={state} />
      )}
    </section>
  )
}
