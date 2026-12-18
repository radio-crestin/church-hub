import { ceilingSteps } from './ceilingSteps'
import { extraSurface } from './extraSurface'
import { GeometryError } from './GeometryError'
import { geometryStats } from './geometryStats'
import { makeSurface } from './makeSurface'
import { heightOn } from './plane'
import { roomWalls } from './roomWalls'
import { uniqueNames } from './uniqueNames'
import { validateGeometry } from './validateGeometry'
import { v3 } from './vector'
import type { RoomGeometry, RoomGeometryInput, Surface } from '../types'

/**
 * Compiles a room description (floor outline, flat ceiling sections, extra
 * surfaces) into the planar surfaces acoustics work with: floor, one wall per
 * floor edge, ceiling sections, steps where sections meet at different heights,
 * and the extras. Throws GeometryError listing every problem.
 */
export function compileGeometry(input: RoomGeometryInput): RoomGeometry {
  const { floor, reversed, sections, problems, warnings } =
    validateGeometry(input)
  if (problems.length) throw new GeometryError(problems)

  const floorSurface = makeSurface(
    'floor',
    'floor',
    'floor',
    floor.map((p) => v3(p.x, p.y, 0)),
    v3(0, 0, 1),
    input.floorMaterial,
  )
  const ceilings = sections.map((s) =>
    makeSurface(
      s.spec.id,
      s.spec.name,
      'ceiling',
      s.outline.map((p) => v3(p.x, p.y, heightOn(s.plane, p))),
      v3(0, 0, -1),
      s.spec.material,
    ),
  )
  const extras = (input.extraSurfaces ?? [])
    .map((e) => extraSurface(e, problems))
    .filter((e): e is Surface => e !== null)
  if (problems.length) throw new GeometryError(problems)

  const surfaces = uniqueNames([
    floorSurface,
    ...roomWalls(floor, sections, input.walls, reversed),
    ...ceilings,
    ...ceilingSteps(floor, sections),
    ...extras,
  ])
  return {
    ...input,
    surfaces,
    stats: geometryStats(floor, sections, surfaces),
    warnings,
  }
}
