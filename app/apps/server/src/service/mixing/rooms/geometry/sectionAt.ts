import { distanceToOutline, pointInPolygon } from './polygon'
import type { Section } from './Section'
import { EDGE_TOLERANCE_M } from './tolerances'
import type { Point2 } from '../types'

/** The ceiling section above p: the one containing it, else one whose edge it lies on. */
export function sectionAt(sections: Section[], p: Point2): Section | undefined {
  return (
    sections.find((s) => pointInPolygon(p, s.outline)) ??
    sections.find((s) => distanceToOutline(p, s.outline) < EDGE_TOLERANCE_M)
  )
}
