import type { Plane } from './plane'
import type { CeilingSection, Point2 } from '../types'

/** A checked ceiling section: its floor outline, its plane and its winding. */
export interface Section {
  spec: CeilingSection
  outline: Point2[]
  plane: Plane
  ccw: boolean
}
