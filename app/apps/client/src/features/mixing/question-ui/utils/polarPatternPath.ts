import type { PolarPattern } from '../types'

/** a in r = a + (1 − a)·cos θ, for the first-order patterns. */
const FIRST_ORDER: Partial<Record<PolarPattern, number>> = {
  cardioid: 0.5,
  supercardioid: 0.37,
  hypercardioid: 0.25,
  omni: 1,
}

function pickup(pattern: PolarPattern, theta: number): number {
  if (pattern === 'figure-8') return Math.abs(Math.cos(theta))
  // A narrow lobe forward: the line of a shotgun.
  if (pattern === 'shotgun') return ((1 + Math.cos(theta)) / 2) ** 5
  const a = FIRST_ORDER[pattern] ?? 0.5
  return Math.abs(a + (1 - a) * Math.cos(theta))
}

/**
 * The pattern's outline around a capsule at 0,0 pointing up (−y), `radius`
 * at its loudest: a rear lobe where the pattern has one.
 */
export function polarPatternPath(
  pattern: PolarPattern,
  radius: number,
): string {
  const points = Array.from({ length: 73 }, (_, i) => {
    const theta = (i / 72) * 2 * Math.PI
    const r = radius * pickup(pattern, theta)
    return `${i === 0 ? 'M' : 'L'}${(r * Math.sin(theta)).toFixed(1)} ${(-r * Math.cos(theta)).toFixed(1)}`
  })
  return `${points.join(' ')} Z`
}
