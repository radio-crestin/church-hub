import type { PolarPattern } from '../types'
import { polarPatternPath } from '../utils/polarPatternPath'

/** Its length behind the capsule, in the diagram's units. */
export const MIC_GLYPH_LENGTH = 26
/** The pickup pattern's radius at its loudest. */
export const MIC_PATTERN_RADIUS = 30

interface MicGlyphProps {
  x: number
  y: number
  /** Clockwise from pointing up. */
  rotateDeg: number
  pattern: PolarPattern
}

/** A mic seen from above or the side: capsule at x,y, body behind it, its pickup pattern faint around it. */
export function MicGlyph({ x, y, rotateDeg, pattern }: MicGlyphProps) {
  return (
    <g
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rotateDeg})`}
    >
      <path
        d={polarPatternPath(pattern, MIC_PATTERN_RADIUS)}
        fill="none"
        strokeWidth="1"
        strokeDasharray="2 2"
        className="stroke-fg-hint"
      />
      <rect
        x={-3}
        y={4}
        width={6}
        height={MIC_GLYPH_LENGTH - 4}
        rx={2}
        className="fill-fg-label"
      />
      <rect
        x={-5}
        y={-5}
        width={10}
        height={10}
        rx={5}
        strokeWidth="1.5"
        className="fill-raised stroke-fg"
      />
    </g>
  )
}
