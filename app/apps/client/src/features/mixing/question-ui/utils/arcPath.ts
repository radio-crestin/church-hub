/** A point `r` from cx,cy at `deg` (0 is +x, clockwise on screen). */
export function pointAt(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

/** An arc around cx,cy from one angle to another (degrees, clockwise on screen). */
export function arcPath(
  cx: number,
  cy: number,
  r: number,
  fromDeg: number,
  toDeg: number,
): string {
  const from = pointAt(cx, cy, r, fromDeg)
  const to = pointAt(cx, cy, r, toDeg)
  const sweep = toDeg > fromDeg ? 1 : 0
  return `M${from.x.toFixed(1)} ${from.y.toFixed(1)} A${r} ${r} 0 0 ${sweep} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`
}
