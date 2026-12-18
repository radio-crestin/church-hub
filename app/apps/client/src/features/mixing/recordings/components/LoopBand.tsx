import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { LoopRegion } from '../types'
import { timeAtX } from '../utils/timeAtX'

interface LoopBandProps {
  durationMs: number
  loop: LoopRegion | null
  loopOn: boolean
  onLoop: (region: LoopRegion | null) => void
}

/** Shorter than this, a drag is a click: it clears the loop. */
const MIN_LOOP_MS = 250

/** The band above the ruler: drag along it to choose the region the loop plays; a click clears it. */
export function LoopBand({ durationMs, loop, loopOn, onLoop }: LoopBandProps) {
  const { t } = useTranslation('mixing')
  const ref = useRef<HTMLDivElement>(null)
  const [from, setFrom] = useState<number | null>(null)
  const [draft, setDraft] = useState<LoopRegion | null>(null)
  const at = (event: React.PointerEvent) =>
    timeAtX(event.clientX, ref.current!, durationMs)
  const region = draft ?? loop
  const span = (a: number, b: number) => ({
    startMs: Math.min(a, b),
    endMs: Math.max(a, b),
  })

  return (
    <div
      ref={ref}
      title={t('recordings.player.loopBand')}
      aria-label={t('recordings.player.loopBand')}
      role="group"
      data-testid="mixing-recordings-loop-band"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        setFrom(at(event))
      }}
      onPointerMove={(event) => {
        if (from !== null) setDraft(span(from, at(event)))
      }}
      onPointerUp={(event) => {
        if (from === null) return
        const next = span(from, at(event))
        setFrom(null)
        setDraft(null)
        onLoop(next.endMs - next.startMs < MIN_LOOP_MS ? null : next)
      }}
      className="relative h-3 cursor-ew-resize touch-none select-none border-b border-line max-md:h-5"
    >
      {region && (
        <span
          data-testid="mixing-recordings-loop-region"
          className={`absolute inset-y-0 ${loopOn || draft ? 'bg-fg-hint' : 'bg-line-strong'}`}
          style={{
            left: `${(region.startMs / durationMs) * 100}%`,
            width: `${((region.endMs - region.startMs) / durationMs) * 100}%`,
          }}
        />
      )}
    </div>
  )
}
