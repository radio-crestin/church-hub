import {
  BufferGeometry,
  Float32BufferAttribute,
  type Material,
  Mesh,
  ShapeUtils,
  Vector2,
} from 'three'

import { toScene } from './toScene'
import type { Surface } from '../types'

/** One flat room surface as a mesh, triangulated in the plane it lies in. */
export function surfaceMesh(surface: Surface, material: Material) {
  const n = surface.normal
  // Drop the axis the surface faces most, so its outline keeps its shape in 2D.
  const drop =
    Math.abs(n.z) >= Math.abs(n.x) && Math.abs(n.z) >= Math.abs(n.y)
      ? 'z'
      : Math.abs(n.y) >= Math.abs(n.x)
        ? 'y'
        : 'x'
  const flat = surface.points.map((p) =>
    drop === 'z'
      ? new Vector2(p.x, p.y)
      : drop === 'y'
        ? new Vector2(p.x, p.z)
        : new Vector2(p.y, p.z),
  )
  const triangles = ShapeUtils.triangulateShape(flat, [])
  const positions = surface.points.flatMap((p) => toScene(p).toArray())
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(triangles.flat())
  geometry.computeVertexNormals()
  return new Mesh(geometry, material)
}
