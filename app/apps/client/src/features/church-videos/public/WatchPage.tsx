import { Code } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { ShareButton } from './ShareButton'
import { VideoNotice } from './VideoNotice'
import { VideosHeader } from './VideosHeader'
import { EmbedDialog } from '../components/EmbedDialog'
import { VideoWhen } from '../components/VideoWhen'
import { useFollowedVideo } from '../hooks/useFollowedVideo'
import { VideoPlayer } from '../player/VideoPlayer'
import type { PublicVideo } from '../types'

/**
 * As wide as a video that fits the window whole, with its title; without it
 * in a short window, a phone held sideways.
 */
const FITS_THE_WINDOW =
  'mx-auto w-full max-w-[max(20rem,min(80rem,calc((100dvh-13rem)*16/9)))] [@media(max-height:31rem)]:max-w-[max(20rem,calc((100dvh-4.75rem)*16/9))]'

/** `/live/<id>`: a livestream and, after it, its recording, for anyone. */
export function WatchPage({ service, id }: { service: string; id: string }) {
  const { t } = useTranslation('videos')
  const { state, video } = useFollowedVideo(service, id)
  useEffect(() => {
    if (video) {
      document.title = [video.title, video.church].filter(Boolean).join(' · ')
    }
  }, [video])

  return (
    <div className="min-h-dvh bg-app pb-[env(safe-area-inset-bottom)]">
      <VideosHeader church={video?.church ?? null} />
      <main
        className="sm:px-6 sm:py-5 sm:[@media(max-height:31rem)]:py-2"
        data-testid="watch-page"
      >
        {state === 'gone' && <VideoNotice notice="videoGone" />}
        {state === 'offline' && <VideoNotice notice="offline" />}
        {state === 'loading' && (
          <div
            className={`${FITS_THE_WINDOW} aspect-video bg-slide sm:rounded-xl`}
            role="status"
            aria-label={t('player.loading')}
          />
        )}
        {video && <WatchedVideo video={video} />}
      </main>
    </div>
  )
}

function WatchedVideo({ video }: { video: PublicVideo }) {
  const { t } = useTranslation('videos')
  const [embeds, setEmbeds] = useState(false)
  // Never the address with what the browser added after a `#`.
  const url = `${window.location.origin}${window.location.pathname}${window.location.search}`
  const embedUrl = url.replace('/live/', '/embed/')

  return (
    <div className={FITS_THE_WINDOW}>
      <VideoPlayer
        video={video}
        autoPlayLive
        className="aspect-video sm:rounded-xl"
      />
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 px-4 pt-4 sm:px-0">
        <div className="min-w-0 flex-1 basis-60">
          <h1
            className="text-balance break-words text-lg font-semibold text-fg"
            data-testid="video-title"
          >
            {video.title}
          </h1>
          <p className="mt-0.5 text-sm text-fg-hint">
            <VideoWhen video={video} />
          </p>
        </div>
        <div className="flex gap-2">
          <ShareButton url={url} title={video.title} />
          <Button
            type="button"
            size="sm"
            variant="raised"
            onClick={() => setEmbeds(true)}
            data-testid="video-embed"
          >
            <Code size={16} strokeWidth={1.5} aria-hidden />
            {t('embed.button')}
          </Button>
        </div>
      </div>
      {embeds && (
        <EmbedDialog
          title={video.title}
          embedUrl={embedUrl}
          onClose={() => setEmbeds(false)}
        />
      )}
    </div>
  )
}
