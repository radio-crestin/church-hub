interface BandFaceProps {
  /** The cap's place, 0 (bottom) to 1 (top). */
  position: number
  /** 0 dB's place: the fill runs from it to the cap. */
  zero: number
  /** Where the cap was: drawn as a dashed outline. */
  from?: number
  /** The cap's outline: the live band shows hover, focus and a drag. */
  capRing?: string
}

/** The cap's height: the track runs from half a cap above the bottom to half a cap below the top. */
const CAP_PX = 10
const along = (position: number) =>
  `calc(${CAP_PX / 2}px + ${position} * (100% - ${CAP_PX}px))`

/** A graphic EQ band's face: the track, the 0 dB line, the fill from it to the cap, and the cap. */
export function BandFace({
  position,
  zero,
  from,
  capRing = 'shadow-[0_0_0_1px_var(--color-line-strong)]',
}: BandFaceProps) {
  return (
    <span aria-hidden="true">
      <span
        className="absolute left-1/2 w-1 -translate-x-1/2 rounded-full bg-field shadow-[inset_0_0_0_1px_var(--color-line)]"
        style={{ top: along(0), bottom: along(0) }}
      />
      <span
        className="absolute left-1 right-1 h-px bg-line-strong"
        style={{ bottom: along(zero) }}
      />
      <span
        className="absolute left-1/2 w-1 -translate-x-1/2 rounded-full bg-fg-hint"
        style={{
          bottom: along(Math.min(zero, position)),
          height: `calc(${Math.abs(position - zero)} * (100% - ${CAP_PX}px))`,
        }}
      />
      {from !== undefined && from !== position && (
        <span
          data-testid="shown-band-before"
          className="absolute left-1/2 h-2.5 w-5 -translate-x-1/2 translate-y-1/2 rounded-sm border border-dashed border-fg-hint"
          style={{ bottom: along(from) }}
        />
      )}
      <span
        className={`absolute left-1/2 h-2.5 w-5 -translate-x-1/2 translate-y-1/2 rounded-sm bg-raised ${capRing}`}
        style={{ bottom: along(position) }}
      />
    </span>
  )
}
