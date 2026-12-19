import type { SourceTopShape } from '../utils/micSourceShapes'

interface SourceTopProps {
  shape: SourceTopShape
  /** Its size in the diagram: centred on x 0, from y 0 to its front at y `depth`. */
  width: number
  depth: number
}

const OUTLINE = 'fill-selected stroke-fg-label'

/** A source seen from above, facing down to the mic, in a few simple shapes. */
export function SourceTop({ shape, width, depth }: SourceTopProps) {
  const w = width / 2
  const d = depth / 2
  switch (shape) {
    case 'head': {
      const nose = depth * 0.15
      return (
        <g strokeWidth="1.5" className={OUTLINE}>
          {/* The nose first: the head covers its base. */}
          <path
            d={`M${-w * 0.2} ${depth - nose * 2.5} L0 ${depth} L${w * 0.2} ${depth - nose * 2.5} Z`}
          />
          <ellipse
            cx={0}
            cy={(depth - nose) / 2}
            rx={w}
            ry={(depth - nose) / 2}
          />
        </g>
      )
    }
    case 'heads':
      return (
        <g strokeWidth="1.5" className={OUTLINE}>
          {[-2 / 3, 0, 2 / 3].map((at) => (
            <ellipse key={at} cx={at * w} cy={d} rx={w / 3.6} ry={d} />
          ))}
        </g>
      )
    case 'cab':
      return (
        <g>
          <rect
            x={-w}
            y={0}
            width={width}
            height={depth}
            rx={2}
            strokeWidth="1.5"
            className={OUTLINE}
          />
          {/* The cone, on the front: its centre is where offsets count from. */}
          <line
            x1={-w / 2}
            x2={w / 2}
            y1={depth}
            y2={depth}
            strokeWidth="3"
            strokeLinecap="round"
            className="stroke-fg"
          />
        </g>
      )
    case 'drum':
      return (
        <g strokeWidth="1.5" className={OUTLINE}>
          <ellipse cx={0} cy={d} rx={w} ry={d} />
          <ellipse cx={0} cy={d} rx={w * 0.82} ry={d * 0.82} fill="none" />
        </g>
      )
    case 'cymbal':
      return (
        <g strokeWidth="1" className={OUTLINE}>
          <ellipse cx={0} cy={d} rx={w} ry={d} />
          <circle cx={0} cy={d} r={Math.min(w, d) * 0.2} />
        </g>
      )
    case 'kit':
      return (
        <g strokeWidth="1.5" className={OUTLINE}>
          <ellipse cx={0} cy={d * 0.9} rx={w * 0.3} ry={d * 0.45} />
          <circle cx={-w * 0.55} cy={d * 1.35} r={Math.min(w, d) * 0.3} />
          <circle cx={w * 0.55} cy={d * 1.25} r={Math.min(w, d) * 0.35} />
          <circle cx={-w * 0.65} cy={d * 0.45} r={Math.min(w, d) * 0.4} />
          <circle cx={w * 0.6} cy={d * 0.4} r={Math.min(w, d) * 0.45} />
        </g>
      )
    case 'body':
      return (
        <ellipse
          cx={0}
          cy={d}
          rx={w}
          ry={d}
          strokeWidth="1.5"
          className={OUTLINE}
        />
      )
    default:
      return (
        <rect
          x={-w}
          y={0}
          width={width}
          height={depth}
          rx={3}
          strokeWidth="1.5"
          className={OUTLINE}
        />
      )
  }
}
