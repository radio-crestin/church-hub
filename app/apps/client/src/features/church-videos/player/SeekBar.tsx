import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatClock } from '../utils/videoTimes'

interface SeekBarProps {
  time: number
  end: number
  onSeek: (time: number) => void
}

/**
 * How far the video is. A drag moves the video when let go, so it never
 * loads what is only passed over; the arrow keys move it by 5 seconds.
 */
export function SeekBar({ time, end, onSeek }: SeekBarProps) {
  const { t } = useTranslation('videos')
  const [dragged, setDragged] = useState<number | null>(null)
  const at = dragged ?? time
  const percent = end > 0 ? Math.min(100, (at / end) * 100) : 0

  const commit = () => {
    if (dragged === null) return
    onSeek(dragged)
    setDragged(null)
  }

  return (
    <div className="relative flex h-5 items-center touch:h-8">
      <input
        type="range"
        min={0}
        max={end || 1}
        step={5}
        value={at}
        aria-label={t('player.position')}
        aria-valuetext={t('player.positionOf', {
          time: formatClock(at),
          length: formatClock(end),
        })}
        data-testid="player-seek"
        onChange={(event) => setDragged(event.currentTarget.valueAsNumber)}
        onPointerUp={commit}
        // The finger scrolled the page instead: the video stays where it is.
        onPointerCancel={() => setDragged(null)}
        onKeyUp={commit}
        onBlur={commit}
        className="peer absolute inset-0 m-0 h-full w-full cursor-pointer touch-pan-y opacity-0"
      />
      <div className="pointer-events-none h-1 w-full rounded-full bg-white/30 peer-focus-visible:ring-2 peer-focus-visible:ring-white">
        <div
          className="h-full rounded-full bg-white"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div
        className="pointer-events-none absolute size-3 -translate-x-1/2 rounded-full bg-white"
        style={{ left: `clamp(6px, ${percent}%, calc(100% - 6px))` }}
      />
    </div>
  )
}
