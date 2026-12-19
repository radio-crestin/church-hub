import { dbToPosition } from '../../utils/faderPosition'

interface FaderFaceProps {
  /** The cap's place on the track, 0 (bottom) to 1 (top). */
  position: number
  /** Where the cap was: drawn as a dashed outline. */
  from?: number
  /** The cap's outline: the live fader's shows hover, focus and a drag. */
  capRing?: string
}

/** Marks beside the track; 0 dB is drawn longer. */
const TICKS = [10, 0, -10, -20, -30, -40, -60].map((db) => ({
  db,
  position: dbToPosition(db),
}))
/** The cap's height: the track runs from half a cap above the bottom to half a cap below the top. */
const CAP_PX = 20
const along = (position: number) =>
  `calc(${CAP_PX / 2}px + ${position} * (100% - ${CAP_PX}px))`

/** A fader's face: its marks, the track filled to the cap, and the cap; drawn by the live Fader and by a shown one. */
export function FaderFace({
  position,
  from,
  capRing = 'shadow-[0_0_0_1px_var(--color-line-strong)]',
}: FaderFaceProps) {
  return (
    <span aria-hidden="true">
      {TICKS.map((tick) => (
        <span
          key={tick.db}
          className={`absolute right-1/2 h-px -translate-y-1/2 ${
            tick.db === 0
              ? 'mr-1.5 w-3 bg-fg-label'
              : 'mr-2 w-1.5 bg-line-strong'
          }`}
          style={{ bottom: along(tick.position) }}
        />
      ))}
      <span
        className="absolute left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-field shadow-[inset_0_0_0_1px_var(--color-line)]"
        style={{ top: along(0), bottom: along(0) }}
      />
      <span
        className="absolute left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-fg-hint"
        style={{
          bottom: along(0),
          height: `calc(${position} * (100% - ${CAP_PX}px))`,
        }}
      />
      {from !== undefined && from !== position && (
        <span
          data-testid="shown-fader-before"
          className="absolute left-1/2 h-5 w-8 -translate-x-1/2 translate-y-1/2 rounded-full border border-dashed border-fg-hint"
          style={{ bottom: along(from) }}
        />
      )}
      <span
        className={`absolute left-1/2 h-5 w-8 -translate-x-1/2 translate-y-1/2 rounded-full bg-raised transition-shadow ${capRing}`}
        style={{ bottom: along(position) }}
      >
        <span className="absolute inset-x-2.5 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-fg-label" />
      </span>
    </span>
  )
}
