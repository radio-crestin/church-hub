import { useTranslation } from 'react-i18next'

import { BroadcastLink } from './BroadcastLink'
import { StudioIcon, YouTubeIcon } from './videoIcons'
import { YouTubeVideoStatusLine } from './YouTubeVideoStatusLine'
import { Button } from '../../../../ui/button/Button'
import type { BroadcastInfo, YouTubeVideoState } from '../../types'
import { openExternalUrl } from '../../utils/openInBrowser'

/** Viewers can't watch the video yet, so its link waits. */
const NOT_READY = new Set<YouTubeVideoState>(['waiting', 'needs-go-live'])

/**
 * The livestream on YouTube: how its video does there and, once viewers can
 * watch it, the link to share and to open it.
 */
export function YouTubeVideoCard({
  broadcast,
  state,
}: {
  broadcast: BroadcastInfo
  state: YouTubeVideoState
}) {
  const { t } = useTranslation('livestream')
  const isReady = !NOT_READY.has(state)
  const studioUrl = `https://studio.youtube.com/video/${broadcast.broadcastId}/livestreaming`

  return (
    <div className="space-y-2 rounded-xl border border-line bg-panel px-4 py-2.5">
      <div className="flex items-center gap-3">
        <YouTubeVideoStatusLine state={state} />
        <div className="flex shrink-0 gap-2">
          {isReady && (
            <Button
              aria-label={t('broadcast.watchLive')}
              variant="ghost"
              size="icon"
              onClick={() => openExternalUrl(broadcast.url)}
              className="text-fg-label hover:text-fg"
            >
              <YouTubeIcon className="w-4 h-4" />
            </Button>
          )}
          <Button
            aria-label={t('broadcast.openStudio')}
            variant="ghost"
            size="icon"
            onClick={() => openExternalUrl(studioUrl)}
            className="text-fg-label hover:text-fg"
          >
            <StudioIcon className="w-4 h-4" />
          </Button>
        </div>
      </div>
      {isReady && <BroadcastLink url={broadcast.url} />}
    </div>
  )
}
