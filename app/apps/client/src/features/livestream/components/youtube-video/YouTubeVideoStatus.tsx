import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { YouTubeState } from './useYouTubeVideo'
import { InlineDot } from '../stream-panel/InlineDot'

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
} as const satisfies Record<YouTubeState, string>

/** The states the operator has something to do about. */
const WARNINGS = new Set<YouTubeState>(['needs-go-live', 'no-signal', 'ended'])

/** What YouTube says of the livestream's video; green only while it is live. */
export function YouTubeVideoStatus({ state }: { state: YouTubeState }) {
  const { t } = useTranslation('livestream')
  return (
    <span role="status" data-testid="youtube-video-status" data-state={state}>
      {WARNINGS.has(state) ? (
        <TriangleAlert
          className="mr-1 inline size-4 align-text-bottom text-warning"
          aria-hidden
        />
      ) : (
        <InlineDot tone={state === 'live' ? 'ok' : 'busy'} />
      )}
      {t(LABELS[state])}
    </span>
  )
}
