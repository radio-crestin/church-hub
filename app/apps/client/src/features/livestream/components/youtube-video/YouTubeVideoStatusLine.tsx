import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import type { YouTubeVideoState } from '../../types'

const LABELS = {
  waiting: 'broadcast.youtube.waiting',
  'needs-go-live': 'broadcast.youtube.needsGoLive',
  live: 'broadcast.youtube.live',
  'no-signal': 'broadcast.youtube.noSignal',
  ended: 'broadcast.youtube.ended',
  unknown: 'broadcast.youtube.unknown',
} as const satisfies Record<YouTubeVideoState, string>

/** The states the operator has something to do about. */
const WARNINGS = new Set<YouTubeVideoState>([
  'needs-go-live',
  'no-signal',
  'ended',
])

/** What YouTube says of the livestream's video; green only while it is live. */
export function YouTubeVideoStatusLine({
  state,
}: {
  state: YouTubeVideoState
}) {
  const { t } = useTranslation('livestream')
  return (
    <p
      role="status"
      data-testid="youtube-video-status"
      data-state={state}
      className="flex min-w-0 flex-1 items-start gap-2 text-sm font-medium text-fg"
    >
      <span className="flex h-5 items-center">
        {WARNINGS.has(state) ? (
          <TriangleAlert className="size-4 text-warning" aria-hidden />
        ) : (
          <SettingsStatusDot tone={state === 'live' ? 'ok' : 'busy'} />
        )}
      </span>
      <span className="min-w-0">{t(LABELS[state])}</span>
    </p>
  )
}
