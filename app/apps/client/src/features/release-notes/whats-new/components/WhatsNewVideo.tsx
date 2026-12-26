import { Clock, Loader2, Play, VideoOff, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaUrl } from '~/features/background-media/hooks/useMediaUrl'
import { Button } from '~/ui/button'
import { createLogger } from '~/utils/logger'
import {
  findVideoProblem,
  type VideoProblem,
} from '../service/findVideoProblem'
import { formatVideoLength } from '../utils/formatVideoLength'

const logger = createLogger('whats-new')

const PROBLEMS = {
  notThere: { Icon: Clock, text: 'whatsNew.videoNotThere' },
  offline: { Icon: WifiOff, text: 'whatsNew.needsInternet' },
  failed: { Icon: VideoOff, text: 'whatsNew.videoFailed' },
} as const satisfies Record<VideoProblem, unknown>

/** `noPicture`: the video is there and its picture isn't. */
type State = 'poster' | 'noPicture' | 'playing' | 'checking' | VideoProblem

interface WhatsNewVideoProps {
  /** `/api/whats-new/<version>/whats-new-<language>`, its files' shared name. */
  source: string
  seconds: number
}

/**
 * The short video that explains a version. Until it is played only its
 * picture is loaded; when it can't be had it says why, and tries again on
 * request.
 */
export function WhatsNewVideo({ source, seconds }: WhatsNewVideoProps) {
  const { t } = useTranslation('releaseNotes')
  const [state, setState] = useState<State>('poster')
  const poster = useMediaUrl(
    state === 'poster' || state === 'playing' ? `${source}.jpg` : null,
  )
  const video = useMediaUrl(state === 'playing' ? `${source}.mp4` : null)

  const fail = async () => {
    setState('checking')
    const problem = await findVideoProblem(`${source}.mp4`)
    logger.warn(`${source}: ${state} can't be loaded (${problem ?? 'there'})`)
    setState(problem ?? (state === 'playing' ? 'failed' : 'noPicture'))
  }
  const { unavailable } = state === 'playing' ? video : poster
  useEffect(() => {
    if (unavailable) void fail()
  }, [unavailable])

  if (state === 'notThere' || state === 'offline' || state === 'failed') {
    const { Icon, text } = PROBLEMS[state]
    return (
      <Frame>
        <div
          role="status"
          data-testid="whats-new-video-problem"
          className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-sm text-fg-label"
        >
          <Icon size={24} strokeWidth={1.5} aria-hidden />
          {t(text)}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setState('poster')}
          >
            {t('whatsNew.tryAgain')}
          </Button>
        </div>
      </Frame>
    )
  }

  if (state === 'playing' || state === 'checking') {
    return (
      <Frame>
        {video.src ? (
          <video
            src={video.src}
            poster={poster.src ?? undefined}
            controls
            autoPlay
            playsInline
            onError={() => void fail()}
            className="h-full w-full bg-slide"
            data-testid="whats-new-video"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-fg-label">
            <Loader2
              size={24}
              strokeWidth={1.5}
              className="animate-spin"
              aria-label={t('whatsNew.loadingVideo')}
            />
          </div>
        )}
      </Frame>
    )
  }

  const length = formatVideoLength(seconds)
  return (
    <Frame>
      {poster.src && (
        <img
          src={poster.src}
          alt=""
          onError={() => void fail()}
          className="h-full w-full object-cover"
        />
      )}
      <button
        type="button"
        onClick={() => setState('playing')}
        aria-label={`${t('whatsNew.watch')}, ${length}`}
        data-tooltip=""
        data-testid="whats-new-play"
        className="group absolute inset-0 flex items-center justify-center bg-black/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white transition-colors group-hover:bg-primary/90">
          <Play size={22} strokeWidth={1.5} fill="currentColor" aria-hidden />
        </span>
        <span className="absolute bottom-3 left-3 rounded-md bg-black/80 px-2 py-1 text-xs font-medium tabular-nums text-white">
          {t('whatsNew.watch')} · {length}
        </span>
      </button>
    </Frame>
  )
}

/** The video's place, 16:9 whatever it shows. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-lg border border-line bg-field">
      {children}
    </div>
  )
}
