import { fitProjection } from './fitProjection'
import type { Box, Project } from './renderTypes'
import { cross, dot, sub, unit } from './vector'
import type { RoomGeometry, Vec3 } from '../types'

/** A perspective camera looking at the room's centre from `direction`, the room filling the panel. */
export function perspectiveProjection(
  geometry: RoomGeometry,
  direction: Vec3,
  box: Box,
): { project: Project; eye: Vec3 } {
  const { min, max } = geometry.stats.bounds
  const target = {
    x: (min.x + max.x) / 2,
    y: (min.y + max.y) / 2,
    z: (min.z + max.z) / 2,
  }
  const size = Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z)
  const d = unit(direction)
  const eye = {
    x: target.x + d.x * size * 1.6,
    y: target.y + d.y * size * 1.6,
    z: target.z + d.z * size * 1.6,
  }
  const forward = unit(sub(target, eye))
  // The room's axes are left-handed (x right, y toward the back, z up), so right = up × forward.
  const right = unit(cross({ x: 0, y: 0, z: 1 }, forward))
  const up = cross(forward, right)
  const raw: Project = (p) => {
    const v = sub(p, eye)
    const depth = dot(v, forward)
    return { x: dot(v, right) / depth, y: -dot(v, up) / depth, depth }
  }
  const corners = geometry.surfaces.flatMap((s) => s.points)
  return { project: fitProjection(raw, corners, box), eye }
}
