import { useTranslation } from 'react-i18next'

import { useFollowedVideo } from '../hooks/useFollowedVideo'
import { VideoPlayer } from '../player/VideoPlayer'

/** `/embed/<id>`: the player alone, filling another website's frame. */
export function EmbedPage({ service, id }: { service: string; id: string }) {
  const { t } = useTranslation('videos')
  const { state, video } = useFollowedVideo(service, id)

  return (
    <main className="h-dvh bg-slide" data-testid="embed-page">
      {video ? (
        <VideoPlayer
          video={video}
          className="h-full"
          overlay={
            <a
              href={window.location.href.replace('/embed/', '/live/')}
              target="_blank"
              rel="noopener"
              data-testid="embed-title"
              className="block truncate bg-black/55 px-4 py-2.5 text-sm font-medium text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
            >
              {[video.title, video.church].filter(Boolean).join(' · ')}
            </a>
          }
        />
      ) : (
        <p
          role="status"
          data-testid={`embed-${state}`}
          className="flex h-full items-center justify-center px-4 text-center text-sm text-white"
        >
          {state === 'gone'
            ? t('notice.videoGone.title')
            : state === 'offline'
              ? t('notice.offline.title')
              : t('player.loading')}
        </p>
      )}
    </main>
  )
}
