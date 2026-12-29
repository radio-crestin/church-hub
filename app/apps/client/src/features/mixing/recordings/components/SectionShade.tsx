import type { LoopRegion } from '../types'

interface SectionShadeProps {
  section: LoopRegion
  durationMs: number
  /** It repeats; else only its ends show. */
  on: boolean
}

/** A mouse takes hold of an end here too; for a finger the band's ends are large enough, and the lanes scroll. */
const EDGE =
  'absolute inset-y-0 w-2 cursor-ew-resize [@media(pointer:fine)]:pointer-events-auto'

/** The selected section over the lanes: lighter while it repeats, its two ends lines that a mouse can drag. */
export function SectionShade({ section, durationMs, on }: SectionShadeProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="mixing-recordings-section-shade"
      className={`pointer-events-none absolute inset-y-0 z-10 border-x ${on ? 'border-fg-label bg-fg/10' : 'border-fg-hint border-dashed'}`}
      style={{
        left: `${(section.startMs / durationMs) * 100}%`,
        width: `${((section.endMs - section.startMs) / durationMs) * 100}%`,
      }}
    >
      <span data-edge="start" className={`${EDGE} -left-1.5`} />
      <span data-edge="end" className={`${EDGE} -right-1.5`} />
    </div>
  )
}
