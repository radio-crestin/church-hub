import { useRef } from 'react'

import { useFrameLoop } from '../hooks/useFrameLoop'
import { formatDuration } from '../utils/formatDuration'

interface LiveClockProps {
  /** The time to show at `now`, in ms. */
  timeAt: (now: number) => number
  tenths?: boolean
  className?: string
  testId?: string
}

/** A clock that follows the live frames at the display's rate, without rendering React. */
export function LiveClock({
  timeAt,
  tenths,
  className,
  testId,
}: LiveClockProps) {
  const ref = useRef<HTMLSpanElement>(null)
  useFrameLoop((now) => {
    const text = formatDuration(timeAt(now), tenths)
    if (ref.current && ref.current.textContent !== text) {
      ref.current.textContent = text
    }
  })
  return (
    <span
      ref={ref}
      data-testid={testId}
      className={`tabular-nums ${className ?? ''}`}
    />
  )
}
