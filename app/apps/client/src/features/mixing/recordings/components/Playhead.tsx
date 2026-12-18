import { useRef } from 'react'

import { useFrameLoop } from '../hooks/useFrameLoop'

interface PlayheadProps {
  positionAt: (now: number) => number
  durationMs: number
}

/** A 1px line in `text` over the ruler and the lanes, moved at the display's rate from the live frames. */
export function Playhead({ positionAt, durationMs }: PlayheadProps) {
  const ref = useRef<HTMLDivElement>(null)
  useFrameLoop((now) => {
    const part = Math.min(1, positionAt(now) / Math.max(1, durationMs))
    if (ref.current) ref.current.style.left = `${part * 100}%`
  })
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-testid="mixing-recordings-playhead"
      className="pointer-events-none absolute inset-y-0 z-30 w-px bg-fg"
    />
  )
}
