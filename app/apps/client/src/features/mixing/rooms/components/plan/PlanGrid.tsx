import type { Bounds } from '../../utils/outlineBounds'

interface PlanGridProps {
  bounds: Bounds
  unit: number
  clipId: string
}

/** A line every metre, inside the floor only. */
export function PlanGrid({ bounds: b, unit, clipId }: PlanGridProps) {
  const xs: number[] = []
  const ys: number[] = []
  for (let x = Math.ceil(b.minX); x < b.maxX; x++) xs.push(x)
  for (let y = Math.ceil(b.minY); y < b.maxY; y++) ys.push(y)
  return (
    <g
      clipPath={`url(#${clipId})`}
      className="stroke-line"
      strokeWidth={unit * 0.08}
    >
      {xs.map((x) => (
        <line key={`x${x}`} x1={x} y1={b.minY} x2={x} y2={b.maxY} />
      ))}
      {ys.map((y) => (
        <line key={`y${y}`} x1={b.minX} y1={y} x2={b.maxX} y2={y} />
      ))}
    </g>
  )
}
