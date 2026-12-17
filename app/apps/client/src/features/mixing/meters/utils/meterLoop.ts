import { BALLISTICS_SETTLE_MS } from './ballistics'

/** After the last frame, meters keep drawing until their bars and peak ticks are back at silence (plus a frame or two). */
const SETTLE_MS = BALLISTICS_SETTLE_MS + 250

type Draw = (now: number) => void

const draws = new Set<Draw>()
let frame = 0
let lastWake = 0

function tick(now: number): void {
  for (const draw of draws) draw(now)
  const settling = now - lastWake < SETTLE_MS
  frame = draws.size > 0 && settling ? requestAnimationFrame(tick) : 0
}

/**
 * One animation loop for every meter on the page, at the display's frame
 * rate. It runs only while frames arrive (and a few seconds after, while
 * meters fall back), never idle.
 */
export function wakeMeterLoop(): void {
  lastWake = performance.now()
  if (!frame && draws.size > 0) frame = requestAnimationFrame(tick)
}

/** Draws on every frame of the loop; returns the unsubscribe. */
export function addMeterDraw(draw: Draw): () => void {
  draws.add(draw)
  if (!frame) frame = requestAnimationFrame(tick)
  return () => {
    draws.delete(draw)
  }
}
