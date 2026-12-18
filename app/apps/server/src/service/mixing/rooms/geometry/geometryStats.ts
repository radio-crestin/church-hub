import { heightOn } from './plane'
import { centroid2, signedArea } from './polygon'
import type { Section } from './Section'
import { round, v3 } from './vector'
import type { GeometryStats, Point2, Surface } from '../types'

/** Volume, areas, heights and bounds of a compiled room. */
export function geometryStats(
  floor: Point2[],
  sections: Section[],
  surfaces: Surface[],
): GeometryStats {
  const volume = sections.reduce(
    (sum, s) =>
      sum +
      Math.abs(signedArea(s.outline)) * heightOn(s.plane, centroid2(s.outline)),
    0,
  )
  const heights = sections.flatMap((s) =>
    s.outline.map((p) => heightOn(s.plane, p)),
  )
  const xs = floor.map((p) => p.x)
  const ys = floor.map((p) => p.y)
  const boundaryArea = surfaces
    .filter((s) => s.boundary)
    .reduce((sum, s) => sum + s.areaM2, 0)
  return {
    volumeM3: round(volume, 2),
    floorAreaM2: round(Math.abs(signedArea(floor)), 2),
    surfaceAreaM2: round(boundaryArea, 2),
    minHeightM: round(Math.min(...heights)),
    maxHeightM: round(Math.max(...heights)),
    bounds: {
      min: v3(Math.min(...xs), Math.min(...ys), 0),
      max: v3(Math.max(...xs), Math.max(...ys), round(Math.max(...heights))),
    },
  }
}
