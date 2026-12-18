interface SpeakerSymbolProps {
  unit: number
  /** 0 = facing +y (down the plan, into the room), positive = toward +x. */
  aimDeg: number
  showCone: boolean
}

const CONE_DEG = 30

/** A speaker: a triangle pointing where it aims, with its coverage as two dashed lines. */
export function SpeakerSymbol({ unit, aimDeg, showCone }: SpeakerSymbolProps) {
  // SVG rotates clockwise from +x; the plan's 0° points down (+y).
  const rotate = -aimDeg
  const cone = unit * 7
  const edge = (deg: number) => {
    const rad = (deg * Math.PI) / 180
    return { x: Math.sin(rad) * cone, y: Math.cos(rad) * cone }
  }
  const left = edge(-CONE_DEG)
  const right = edge(CONE_DEG)
  return (
    <g transform={`rotate(${rotate})`}>
      {showCone && (
        <g
          className="stroke-line-strong"
          strokeWidth={unit * 0.12}
          strokeDasharray={`${unit * 0.4} ${unit * 0.4}`}
        >
          <line x1={0} y1={0} x2={left.x} y2={left.y} />
          <line x1={0} y1={0} x2={right.x} y2={right.y} />
        </g>
      )}
      <path
        d={`M ${-unit} ${-unit * 0.8} L ${unit} ${-unit * 0.8} L 0 ${unit} Z`}
        className="fill-panel stroke-fg"
        strokeWidth={unit * 0.18}
        strokeLinejoin="round"
      />
    </g>
  )
}
