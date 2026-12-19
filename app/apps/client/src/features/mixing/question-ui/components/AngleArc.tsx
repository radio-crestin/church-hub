import { arcPath, pointAt } from '../utils/arcPath'
import { DiagramText } from './DiagramText'

interface AngleArcProps {
  cx: number
  cy: number
  /** Degrees, clockwise on screen from +x. */
  fromDeg: number
  toDeg: number
  label: string
}

/** The angle between two directions from a point, with its value beside it. */
export function AngleArc({ cx, cy, fromDeg, toDeg, label }: AngleArcProps) {
  const text = pointAt(cx, cy, 32, (fromDeg + toDeg) / 2)
  return (
    <g>
      <path
        d={arcPath(cx, cy, 20, fromDeg, toDeg)}
        fill="none"
        strokeWidth="1"
        className="stroke-fg-label"
      />
      <DiagramText x={text.x} y={text.y + 3.5} anchor="middle">
        {label}
      </DiagramText>
    </g>
  )
}

