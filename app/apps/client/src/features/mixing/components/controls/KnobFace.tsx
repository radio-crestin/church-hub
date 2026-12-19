interface KnobFaceProps {
  /** Where it points, 0 (fully left) to 1 (fully right). */
  position: number
  /** Where it pointed before: the arc between is drawn as the change, a dot marks the old place. */
  from?: number
  className?: string
}

/** The knob's arc: from 7 to 5 o'clock. */
const SWEEP = 270
const START = ((90 + (360 - SWEEP) / 2) * Math.PI) / 180

function arcPath(from: number, to: number): string {
  const r = 15
  const angle = (at: number) => START + (at * SWEEP * Math.PI) / 180
  const point = (at: number) =>
    `${20 + r * Math.cos(angle(at))} ${20 + r * Math.sin(angle(at))}`
  const large = (to - from) * SWEEP > 180 ? 1 : 0
  return `M ${point(from)} A ${r} ${r} 0 ${large} 1 ${point(Math.max(to, from + 0.001))}`
}

function dotAt(at: number): { cx: number; cy: number } {
  const angle = START + (at * SWEEP * Math.PI) / 180
  return { cx: 20 + 15 * Math.cos(angle), cy: 20 + 15 * Math.sin(angle) }
}

/**
 * A knob's face: the arc filled to its value and the pointer. Drawn by the
 * live Knob and by a shown one, which adds where it was: a turn up is the
 * arc drawn darker, a turn down the arc it lost dashed.
 */
export function KnobFace({ position, from, className }: KnobFaceProps) {
  const up = from !== undefined && position > from
  const down = from !== undefined && position < from
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d={arcPath(0, 1)}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        className="stroke-line"
      />
      <path
        d={arcPath(0, up ? (from ?? 0) : position)}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        className="stroke-fg-label"
      />
      {up && (
        <path
          d={arcPath(from ?? 0, position)}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          className="stroke-fg"
          data-arc="up"
        />
      )}
      {down && (
        <path
          d={arcPath(position, from ?? 0)}
          fill="none"
          strokeWidth="1.5"
          strokeDasharray="2 2.5"
          className="stroke-fg-hint"
          data-arc="down"
        />
      )}
      {from !== undefined && from !== position && (
        <circle {...dotAt(from)} r="2" className="fill-fg-hint" />
      )}
      <circle
        cx="20"
        cy="20"
        r="9"
        className="fill-raised stroke-line-strong"
        strokeWidth="1"
      />
      <line
        x1="20"
        y1="20"
        x2="20"
        y2="13"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-fg"
        transform={`rotate(${-SWEEP / 2 + position * SWEEP} 20 20)`}
      />
    </svg>
  )
}
