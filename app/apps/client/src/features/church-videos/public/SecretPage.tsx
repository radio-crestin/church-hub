import { Lock, Video } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '~/ui/page/EmptyState'
import { VideoNotice } from './VideoNotice'
import { VideosHeader } from './VideosHeader'
import { OlderVideosButton } from '../components/OlderVideosButton'
import { VideoThumb } from '../components/VideoThumb'
import { VideoWhen } from '../components/VideoWhen'
import { VIDEO_GRID } from '../components/videoGrid'
import { useSecretPage } from '../hooks/useSecretPage'
import type { ListedVideo } from '../types'

/**
 * `/videos#t=<token>`: all of a church's videos, for whoever has its secret
 * link. The hub pushes each new one here, and closes the page once the
 * link is replaced or turned off.
 */
export function SecretPage({
  service,
  token,
}: {
  service: string
  token: string
}) {
  const { t } = useTranslation('videos')
  const { state, content, older } = useSecretPage(service, token)
  useEffect(() => {
    document.title = [t('title'), content?.church].filter(Boolean).join(' · ')
  }, [content?.church, t])

  return (
    <div className="flex min-h-dvh flex-col bg-app pb-[env(safe-area-inset-bottom)]">
      <VideosHeader church={content?.church ?? null}>
        {content && (
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-fg-hint">
            <Lock size={14} strokeWidth={1.75} aria-hidden />
            {t('secret.title')}
          </span>
        )}
      </VideosHeader>
      <main
        className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6"
        data-testid="secret-page"
      >
        {state === 'gone' && <VideoNotice notice="linkGone" />}
        {state === 'offline' && <VideoNotice notice="offline" />}
        {state === 'loading' && (
          <p role="status" className="text-sm text-fg-hint">
            {t('loading')}
          </p>
        )}
        {content && (
          <>
            <h1 className="mb-5 text-2xl font-semibold tracking-[-0.02em] text-fg">
              {t('title')}
            </h1>
            {content.videos.length > 0 ? (
              <ul className={VIDEO_GRID}>
                {content.videos.map((video) => (
                  <li key={video.id}>
                    <VideoLink video={video} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Video}
                title={t('secret.empty')}
                hint={t('secret.emptyHint')}
              />
            )}
            {older && (
              <OlderVideosButton
                onClick={older.show}
                isLoading={older.isLoading}
                hasFailed={older.hasFailed}
              />
            )}
          </>
        )}
      </main>
    </div>
  )
}

/** A video in the grid, opening its own page (on the same service). */
function VideoLink({ video }: { video: ListedVideo }) {
  return (
    <a
      href={`/live/${video.id}${window.location.search}`}
      data-testid={`video-${video.id}`}
      className="group block rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-4 focus-visible:ring-offset-app"
    >
      <VideoThumb video={video} />
      <h2 className="mt-2.5 line-clamp-2 break-words text-sm font-medium text-fg group-hover:underline">
        {video.title}
      </h2>
      <p className="mt-0.5 text-xs text-fg-hint">
        <VideoWhen video={video} />
      </p>
    </a>
  )
}
