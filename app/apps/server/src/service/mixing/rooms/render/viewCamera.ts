import type { RoomCamera } from './cameraPresets'
import { cross, dot, sub, unit } from './vector'
import { nextPoint } from '../geometry/nextPoint'
import type { Vec3 } from '../types'

/** Nothing nearer the camera than this many metres is drawn. */
const NEAR = 0.05

type Pixel = { x: number; y: number }

/**
 * A pinhole camera for a picture of width × height pixels: room points to
 * camera space (x right, y up, z forward) and to pixels, polygons and
 * segments cut at the near plane.
 */
export function viewCamera(camera: RoomCamera, width: number, height: number) {
  const forward = unit(sub(camera.target, camera.eye))
  const right = unit(
    Math.abs(forward.z) > 0.9999
      ? { x: 1, y: 0, z: 0 }
      : cross({ x: 0, y: 0, z: 1 }, forward),
  )
  const up = cross(forward, right)
  const f = height / 2 / Math.tan((camera.fovDeg * Math.PI) / 360)
  const toCamera = (p: Vec3): Vec3 => {
    const v = sub(p, camera.eye)
    return { x: dot(v, right), y: dot(v, up), z: dot(v, forward) }
  }
  const toScreen = (c: Vec3): Pixel => ({
    x: width / 2 + (c.x / c.z) * f,
    y: height / 2 - (c.y / c.z) * f,
  })
  const cut = (a: Vec3, b: Vec3): Vec3 => {
    const t = (NEAR - a.z) / (b.z - a.z)
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR }
  }
  /** A point on the picture, or null behind the camera. */
  const project = (p: Vec3) => {
    const c = toCamera(p)
    return c.z < NEAR ? null : { ...toScreen(c), depth: c.z }
  }
  /** A polygon cut at the near plane (Sutherland–Hodgman); null when nothing is in front. */
  const polygonOnScreen = (points: Vec3[]) => {
    const cam = points.map(toCamera)
    const kept: Vec3[] = []
    cam.forEach((a, i) => {
      const b = nextPoint(cam, i)
      if (a.z >= NEAR) kept.push(a)
      if (a.z >= NEAR !== b.z >= NEAR) kept.push(cut(a, b))
    })
    if (kept.length < 3) return null
    return {
      pts: kept.map(toScreen),
      depth: kept.reduce((s, p) => s + p.z, 0) / kept.length,
    }
  }
  /** A segment cut at the near plane, or null behind the camera. */
  const segmentOnScreen = (a: Vec3, b: Vec3): [Pixel, Pixel] | null => {
    const ca = toCamera(a)
    const cb = toCamera(b)
    if (ca.z < NEAR && cb.z < NEAR) return null
    return [
      toScreen(ca.z < NEAR ? cut(ca, cb) : ca),
      toScreen(cb.z < NEAR ? cut(cb, ca) : cb),
    ]
  }
  return { eye: camera.eye, f, project, polygonOnScreen, segmentOnScreen }
}

export type ViewCamera = ReturnType<typeof viewCamera>
