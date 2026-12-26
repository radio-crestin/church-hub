import { BALLISTICS_SETTLE_MS } from './ballistics'

/** After the last frame, meters keep drawing until their bars and peak ticks are back at silence (plus a frame or two). */
const SETTLE_MS = BALLISTICS_SETTLE_MS + 250

type Draw = (now: number) => void

/**
 * How long the loop waits after it drew bars: on most displays they are then
 * drawn on every second frame, 30 times a second. The consoles send levels 20
 * times a second and the bars ease between them, so more frames look the same
 * and cost twice as much: a mixer has a hundred meters.
 */
const BAR_WAIT_MS = 20

const draws = new Set<Draw>()
const barDraws = new Set<Draw>()
let barsDrawn = 0
let wait = 0
let frame = 0
let lastWake = 0
let fresh = false
const mode = () => (window as unknown as { meterMode?: string }).meterMode ?? 'wait'
const count = () => {
  const w = window as unknown as { barTicks?: number }
  w.barTicks = (w.barTicks ?? 0) + 1
}

function tick(now: number): void {
  frame = 0
  for (const draw of draws) draw(now)
  if (now - barsDrawn > BAR_WAIT_MS || mode() === 'every' || (mode() === 'fresh' && fresh)) {
    fresh = false
    barsDrawn = now
    count()
    for (const draw of barDraws) draw(now)
  }
  if (now - lastWake >= SETTLE_MS) return
  // Only bars: no frame is asked for until they are due, so the page rests.
  if (draws.size > 0 || mode() === 'every') requestFrame()
  else if (barDraws.size > 0)
    wait = window.setTimeout(requestFrame, BAR_WAIT_MS)
}

function requestFrame(): void {
  clearTimeout(wait)
  wait = 0
  if (!frame) frame = requestAnimationFrame(tick)
}

/**
 * One animation loop for every meter on the page. It runs only while frames
 * arrive (and a few seconds after, while meters fall back), never idle.
 */
export function wakeMeterLoop(): void {
  lastWake = performance.now()
  fresh = true
  if ((!wait || mode() === 'fresh') && (draws.size > 0 || barDraws.size > 0)) requestFrame()
}

/** Draws on every frame the display shows; returns the unsubscribe. */
export function addMeterDraw(draw: Draw): () => void {
  return addDraw(draws, draw)
}

/** Draws when bars are due (BAR_WAIT_MS); returns the unsubscribe. */
export function addBarDraw(draw: Draw): () => void {
  return addDraw(barDraws, draw)
}

function addDraw(to: Set<Draw>, draw: Draw): () => void {
  to.add(draw)
  requestFrame()
  return () => {
    to.delete(draw)
  }
}
