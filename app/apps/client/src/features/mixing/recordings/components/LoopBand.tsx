import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useInfo } from '../../hooks/useInfoLine'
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

/**
 * The band above the ruler, a quiet field that lightens under the pointer:
 * drag along it to choose the region the loop plays; a click clears it.
 * The region is filled in `text-label` while the loop is on, outlined while off.
 */
export function LoopBand({ durationMs, loop, loopOn, onLoop }: LoopBandProps) {
  const { t } = useTranslation('mixing')
  const ref = useRef<HTMLDivElement>(null)
  const info = useInfo(t('recordings.info.loopBand'))
  const [from, setFrom] = useState<number | null>(null)
  const [draft, setDraft] = useState<LoopRegion | null>(null)
  const at = (event: React.PointerEvent) =>
    timeAtX(event.clientX, ref.current!, durationMs)
  const region = draft ?? loop
  const span = (a: number, b: number) => ({
    startMs: Math.min(a, b),
    endMs: Math.max(a, b),
  })
  const cancel = () => {
    setFrom(null)
    setDraft(null)
  }

  return (
    <div
      ref={ref}
      title={t('recordings.player.loopBand')}
      aria-label={t('recordings.player.loopBand')}
      role="group"
      data-testid="mixing-recordings-loop-band"
      {...info}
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
        cancel()
        onLoop(next.endMs - next.startMs < MIN_LOOP_MS ? null : next)
      }}
      onPointerCancel={cancel}
      className="relative h-3 cursor-ew-resize touch-none select-none border-b border-line bg-field hover:bg-hover max-md:h-6"
    >
      {region && (
        <span
          data-testid="mixing-recordings-loop-region"
          className={`absolute inset-y-0 ${loopOn || draft ? 'bg-fg-label' : 'shadow-[inset_0_0_0_1px_var(--color-fg-hint)]'}`}
          style={{
            left: `${(region.startMs / durationMs) * 100}%`,
            width: `${((region.endMs - region.startMs) / durationMs) * 100}%`,
          }}
        />
      )}
    </div>
  )
}
