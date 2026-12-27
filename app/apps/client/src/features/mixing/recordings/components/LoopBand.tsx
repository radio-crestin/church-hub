import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { LoopEdge } from './LoopEdge'
import { useInfo } from '../../hooks/useInfoLine'
import type { SectionDrag } from '../hooks/useSectionDrag'
import type { LoopRegion } from '../types'
import { loopFrom } from '../utils/loopFrom'

interface LoopBandProps {
  durationMs: number
  loop: LoopRegion | null
  loopOn: boolean
  onLoop: (region: LoopRegion | null, on?: boolean) => void
  drag: SectionDrag
  /** How much time is on screen: how long a section set without a drag is. */
  visibleMs: number
  /** Where the playhead is now: a loop set from the keyboard starts there. */
  positionAt: (now: number) => number
}

/**
 * The band above the ruler, a quiet field that lightens under the pointer:
 * drag along it, with a finger too, to select the section that repeats, and
 * drag its ends to move them; a click clears it. Empty, it says so. The
 * section is filled in `text-label` while it repeats, outlined while it
 * doesn't. From the keyboard: with no section the band is a button that sets
 * one at the playhead; then its start and end are sliders (LoopEdge), Delete
 * clears it.
 */
export function LoopBand({
  durationMs,
  loop,
  loopOn,
  onLoop,
  drag,
  visibleMs,
  positionAt,
}: LoopBandProps) {
  const { t } = useTranslation('mixing')
  const start = useRef<HTMLSpanElement>(null)
  const set = useRef<HTMLButtonElement>(null)
  /** A key set or cleared the loop: focus follows to what replaced the control it was on. */
  const keyed = useRef(false)
  const info = useInfo(t('recordings.info.loopBand'))
  const { draft } = drag
  const region = draft ?? loop
  const onKeyLoop = (next: LoopRegion | null) => {
    keyed.current = (next === null) !== (loop === null)
    onLoop(next, next !== null && (loop === null || loopOn))
  }

  useEffect(() => {
    if (!keyed.current) return
    keyed.current = false
    ;(loop ? start.current : set.current)?.focus()
  }, [loop])

  return (
    <div
      data-tooltip={t('recordings.player.loopBand')}
      aria-label={t('recordings.player.loopBand')}
      role="group"
      data-testid="mixing-recordings-loop-band"
      {...info}
      {...drag.handlers({ touch: true })}
      onClick={(event) => {
        // Enter or Space on the button below has no detail; a press on an end only takes hold of it.
        const { edge } = (event.target as HTMLElement).dataset
        if (event.detail > 0 && loop && !edge) onLoop(null)
      }}
      className="relative h-5 shrink-0 cursor-ew-resize touch-none select-none border-b border-line bg-field hover:bg-hover max-md:h-11"
    >
      {!region && (
        <span className="pointer-events-none sticky left-[8.5rem] flex h-full w-fit max-w-full items-center px-2 text-xs text-fg-hint md:left-72">
          <span className="truncate">{t('recordings.player.loopHint')}</span>
        </span>
      )}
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
              onKeyLoop(
                loopFrom(positionAt(performance.now()), durationMs, visibleMs),
              )
            }
          }}
          className="absolute inset-0 cursor-ew-resize outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        />
      )}
    </div>
  )
}
