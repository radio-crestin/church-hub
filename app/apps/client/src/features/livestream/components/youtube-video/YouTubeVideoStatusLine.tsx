import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import type { YouTubeSectionState } from './useYouTubeSection'

const LABELS = {
  loading: 'broadcast.loading',
  idle: 'broadcast.youtube.idle',
  stopping: 'stream.stopping',
  'not-connected': 'broadcast.youtube.notConnected',
  'web-only': 'broadcast.youtube.webOnly',
  waiting: 'broadcast.youtube.waiting',
  'needs-go-live': 'broadcast.youtube.needsGoLive',
  live: 'broadcast.youtube.live',
  'no-signal': 'broadcast.youtube.noSignal',
  ended: 'broadcast.youtube.ended',
  unknown: 'broadcast.youtube.unknown',
} as const satisfies Record<YouTubeSectionState, string>

/** The states the operator has something to do about. */
const WARNINGS = new Set<YouTubeSectionState>([
  'needs-go-live',
  'no-signal',
  'ended',
])

/** What YouTube says of the livestream's video; green only while it is live. */
export function YouTubeVideoStatusLine({
  state,
}: {
  state: YouTubeSectionState
}) {
  const { t } = useTranslation('livestream')
  return (
    <p
      role="status"
      data-testid="youtube-video-status"
      data-state={state}
      className="mt-0.5 flex items-start gap-2 text-sm text-fg-body"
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
