/**
 * Stiffness of the scroll spring, as its natural frequency (rad/s). At 20 a
 * short hop is visually done in ~150 ms and a long one in ~300 ms: quick
 * enough for list navigation, slow enough to follow where the list went.
 */
export const SCROLL_SPRING_OMEGA = 20

/**
 * Advances a critically damped spring by `dt` seconds toward `target`. The
 * exact solution, not an integration step, so the motion is the same at 60
 * and 120 Hz and never overshoots: no bounce.
 */
export function stepScrollSpring(
  position: number,
  velocity: number,
  target: number,
  dt: number,
) {
  const omega = SCROLL_SPRING_OMEGA
  const offset = position - target
  const decay = Math.exp(-omega * dt)
  const drift = velocity + omega * offset
  return {
    position: target + (offset + drift * dt) * decay,
    velocity: (velocity - omega * drift * dt) * decay,
  }
}
