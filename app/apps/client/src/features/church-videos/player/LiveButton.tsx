import { useTranslation } from 'react-i18next'

import { LiveBadge } from '../components/LiveBadge'

interface LiveButtonProps {
  /** The video plays what happens now, not something from before. */
  atLive: boolean
  onGoLive: () => void
}

/** "Live" while the video follows the livestream; else the way back to now. */
export function LiveButton({ atLive, onGoLive }: LiveButtonProps) {
  const { t } = useTranslation('videos')
  if (atLive) return <LiveBadge />
  return (
    <button
      type="button"
      onClick={onGoLive}
      data-testid="player-go-live"
      className="h-9 rounded-lg px-2 text-xs font-semibold text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white touch:h-11"
    >
      {t('player.goLive')}
    </button>
  )
}
