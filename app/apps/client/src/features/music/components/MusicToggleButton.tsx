import { Pause, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { ServerAudioPlayer } from '../hooks'
import { trackTitle } from '../utils'

/** Play or pause the track loaded, as an icon button named after it. */
export function MusicToggleButton({
  player,
  className,
  testId,
}: {
  player: ServerAudioPlayer
  className: string
  testId: string
}) {
  const { t } = useTranslation('music')
  const track = player.currentTrack
  const title = track ? trackTitle(track) : ''
  const label = player.state.isPlaying
    ? t('controls.pauseTrack', { title })
    : t('controls.playTrack', { title })
  const Icon = player.state.isPlaying ? Pause : Play

  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      onClick={player.togglePlayPause}
      aria-label={label}
      title={label}
      data-testid={testId}
    >
      <Icon className="h-4 w-4" strokeWidth={1.5} />
    </Button>
  )
}
