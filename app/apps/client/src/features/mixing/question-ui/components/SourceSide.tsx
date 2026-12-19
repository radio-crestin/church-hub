import type { SourceSideShape } from '../utils/micSourceShapes'

interface SourceSideProps {
  shape: SourceSideShape
  /** Its size in the diagram: from x −`width` to its front at x 0. */
  width: number
  tall: number
  /** The height the mic aims at, as a y (the floor is y 0, up is negative). */
  aimY: number
}

const OUTLINE = 'fill-selected stroke-fg-label'

/** A source seen from the side, facing right to the mic, on a stand or body down to the floor. */
export function SourceSide({ shape, width, tall, aimY }: SourceSideProps) {
  const half = tall / 2
  // Never through the floor: a low source sits on it.
  const top = Math.min(aimY - half, -tall)
  const bottom = top + tall
  return (
    <g>
      {bottom < 0 &&
        (shape === 'head' ? (
          <rect
            x={-width * 0.85}
            y={bottom + 2}
            width={width * 0.7}
            height={-bottom - 2}
            rx={4}
            className="fill-selected"
          />
        ) : (
          <line
            x1={-width / 2}
            x2={-width / 2}
            y1={bottom}
            y2={0}
            strokeWidth="1.5"
            className="stroke-fg-label"
          />
        ))}
      {shape === 'head' && (
        <ellipse
          cx={-width / 2}
          cy={top + half}
          rx={width / 2}
          ry={half}
          strokeWidth="1.5"
          className={OUTLINE}
        />
      )}
      {shape === 'box' && (
        <rect
          x={-width}
          y={top}
          width={width}
          height={tall}
          rx={2}
          strokeWidth="1.5"
          className={OUTLINE}
        />
      )}
      {shape === 'disc' && (
        <ellipse
          cx={-width / 2}
          cy={top + half}
          rx={width / 2}
          ry={Math.max(half, 1.5)}
          strokeWidth="1.5"
          className={OUTLINE}
        />
      )}
      {/* The point the mic aims at: a mouth, a cone, a drum head. */}
      <circle cx={0} cy={aimY} r={2.5} className="fill-fg" />
    </g>
  )
}
