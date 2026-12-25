import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatClock } from '../utils/videoTimes'

interface SeekBarProps {
  time: number
  end: number
  onSeek: (time: number) => void
}

const STEP_SECONDS = 5

/**
 * How far the video is. A drag moves the video when let go, so it never
 * loads what is only passed over; the arrow keys move it by 5 seconds.
 */
export function SeekBar({ time, end, onSeek }: SeekBarProps) {
  const { t } = useTranslation('videos')
  const input = useRef<HTMLInputElement>(null)
  const [dragged, setDragged] = useState<number | null>(null)
  const at = Math.min(dragged ?? time, end)
  const percent = end > 0 ? (at / end) * 100 : 0

  const letGo = () => {
    if (dragged === null) return
    onSeek(dragged)
    setDragged(null)
  }
  // The browser's own "change", which React has no prop for: a key, a screen
  // reader, or a browser that moves the slider once more after the pointerup.
  // It says nothing of a drag back to where it began: that takes the pointerup.
  const onChanged = useEffectEvent(letGo)
  useEffect(() => {
    const element = input.current
    const listener = () => onChanged()
    element?.addEventListener('change', listener)
    return () => element?.removeEventListener('change', listener)
  }, [])

  return (
    <div className="relative flex h-5 items-center touch:h-8">
      <input
        ref={input}
        type="range"
        min={0}
        max={end || 1}
        step={STEP_SECONDS}
        // On a step, as the browser would put it: else React takes the
        // browser's rounding for a drag.
        value={Math.floor(at / STEP_SECONDS) * STEP_SECONDS}
        aria-label={t('player.position')}
        aria-valuetext={t('player.positionOf', {
          time: formatClock(at),
          length: formatClock(end),
        })}
        data-testid="player-seek"
        onChange={(event) => setDragged(event.currentTarget.valueAsNumber)}
        onPointerUp={letGo}
        // The finger scrolled the page instead: the video stays where it is.
        onPointerCancel={() => setDragged(null)}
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
