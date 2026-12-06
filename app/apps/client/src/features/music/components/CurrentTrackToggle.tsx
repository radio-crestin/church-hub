import { Pause, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PlayingBars } from './PlayingBars'

/** Where the button shows its action instead of the bars. */
const SHOW_ACTION =
  'group-hover/row:block group-focus-visible/row:block group-focus-visible/toggle:block pointer-coarse:block'
const SHOW_BARS =
  'group-hover/row:hidden group-focus-visible/row:hidden group-focus-visible/toggle:hidden pointer-coarse:hidden'

interface CurrentTrackToggleProps {
  isPlaying: boolean
  onToggle: () => void
}

/**
 * The current track's marker in a list row (the row carries `group/row`):
 * bars that bounce while it plays and stand still while it is paused. Over
 * the row, on keyboard focus, or always on a touch screen, it turns into the
 * pause (or resume) button, which never starts the track over.
 */
export function CurrentTrackToggle({
  isPlaying,
  onToggle,
}: CurrentTrackToggleProps) {
  const { t } = useTranslation('music')
  const label = isPlaying ? t('player.pause') : t('player.resume')
  const ActionIcon = isPlaying ? Pause : Play

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      // Enter and Space also drive the projection app-wide (the window's
      // slide keys, which cancel a button's own click): taken here, they
      // only pause or resume.
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        e.stopPropagation()
        onToggle()
      }}
      title={label}
      aria-label={label}
      data-testid="music-current-toggle"
      data-state={isPlaying ? 'playing' : 'paused'}
      className="group/toggle -m-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
    >
      <PlayingBars
        animated={isPlaying}
        className={`${isPlaying ? 'text-live' : 'text-fg-label'} ${SHOW_BARS}`}
      />
      <ActionIcon
        className={`hidden h-3.5 w-3.5 fill-current text-fg ${SHOW_ACTION}`}
        strokeWidth={1.75}
      />
    </button>
  )
}
