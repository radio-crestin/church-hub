import type { Vec3 } from './types'

/** Speed of sound, m/s. */
export const SPEED_OF_SOUND = 343

export const subtract = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
})

export const vectorLength = (v: Vec3) => Math.hypot(v.x, v.y, v.z)

export const round = (n: number, digits = 1) => Number(n.toFixed(digits))

/** Unit vector along an aim: aimDeg 0 = +y, positive toward +x; tiltDeg positive = up. */
export function aimVector(aimDeg = 0, tiltDeg = 0): Vec3 {
  const aim = (aimDeg * Math.PI) / 180
  const tilt = (tiltDeg * Math.PI) / 180
  return {
    x: Math.sin(aim) * Math.cos(tilt),
    y: Math.cos(aim) * Math.cos(tilt),
    z: Math.sin(tilt),
  }
}

/** Angle in degrees between an aim and the direction from `from` to `to`. */
export function offAxisDeg(from: Vec3, aim: Vec3, to: Vec3): number {
  const d = subtract(to, from)
  const cos = (d.x * aim.x + d.y * aim.y + d.z * aim.z) / (vectorLength(d) || 1)
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
}
