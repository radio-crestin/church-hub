import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoopEdge } from './LoopEdge'
import { useInfo } from '../../hooks/useInfoLine'
import type { LoopRegion } from '../types'
import { loopFrom } from '../utils/loopFrom'
import { MIN_LOOP_MS } from '../utils/movedLoop'
import { timeAtX } from '../utils/timeAtX'

interface LoopBandProps {
  durationMs: number
  loop: LoopRegion | null
  loopOn: boolean
  onLoop: (region: LoopRegion | null) => void
  /** Where the playhead is now: a loop set from the keyboard starts there. */
  positionAt: (now: number) => number
}

/**
 * The band above the ruler, a quiet field that lightens under the pointer:
 * drag along it to choose the region the loop plays; a click clears it.
 * The region is filled in `text-label` while the loop is on, outlined while off.
 * From the keyboard: with no loop the band is a button that sets one at the
 * playhead; then its start and end are sliders (LoopEdge), Delete clears it.
 */
export function LoopBand({
  durationMs,
  loop,
  loopOn,
  onLoop,
  positionAt,
}: LoopBandProps) {
  const { t } = useTranslation('mixing')
  const ref = useRef<HTMLDivElement>(null)
  const start = useRef<HTMLSpanElement>(null)
  const set = useRef<HTMLButtonElement>(null)
  /** A key set or cleared the loop: focus follows to what replaced the control it was on. */
  const keyed = useRef(false)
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
  const onKeyLoop = (next: LoopRegion | null) => {
    keyed.current = (next === null) !== (loop === null)
    onLoop(next)
  }

  useEffect(() => {
    if (!keyed.current) return
    keyed.current = false
    ;(loop ? start.current : set.current)?.focus()
  }, [loop])

  return (
    <div
      ref={ref}
      data-tooltip={t('recordings.player.loopBand')}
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
      className="relative h-3 shrink-0 cursor-ew-resize touch-none select-none border-b border-line bg-field hover:bg-hover max-md:h-11"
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
      {loop ? (
        <>
          <LoopEdge
            ref={start}
            edge="start"
            loop={loop}
            durationMs={durationMs}
            onLoop={onKeyLoop}
          />
          <LoopEdge
            edge="end"
            loop={loop}
            durationMs={durationMs}
            onLoop={onKeyLoop}
          />
        </>
      ) : (
        <button
          ref={set}
          type="button"
          aria-label={t('recordings.player.loopSet')}
          data-testid="mixing-recordings-loop-set"
          // A pointer drags the band; only Enter or Space (detail 0) sets a loop here.
          onClick={(event) => {
            if (event.detail === 0) {
              onKeyLoop(loopFrom(positionAt(performance.now()), durationMs))
            }
          }}
          className="absolute inset-0 cursor-ew-resize outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        />
      )}
    </div>
  )
}
