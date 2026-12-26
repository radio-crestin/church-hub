import { BALLISTICS_SETTLE_MS } from './ballistics'

/** After the last frame, meters keep drawing until their bars and peak ticks are back at silence (plus a frame or two). */
const SETTLE_MS = BALLISTICS_SETTLE_MS + 250

type Draw = (now: number) => void

/**
 * How long the loop waits after it drew bars. The consoles send levels 20
 * times a second; bars show them as they arrive (showNewLevels) and ease once
 * more in between, so more frames look the same and only cost more: a mixer
 * has a hundred meters.
 */
const BAR_WAIT_MS = 20

const draws = new Set<Draw>()
const barDraws = new Set<Draw>()
let barsDrawn = 0
let wait = 0
let frame = 0
let lastWake = 0

function tick(now: number): void {
  frame = 0
  for (const draw of draws) draw(now)
  if (now - barsDrawn > BAR_WAIT_MS) drawBars(now)
  goOn(now)
}

function drawBars(now: number): void {
  barsDrawn = now
  for (const draw of barDraws) draw(now)
}

/** Asks for the next frame. With only bars, none until they are due, so the page rests. */
function goOn(now: number): void {
  if (now - lastWake >= SETTLE_MS) return
  if (draws.size > 0) requestFrame()
  else if (barDraws.size > 0) {
    clearTimeout(wait)
    wait = window.setTimeout(requestFrame, BAR_WAIT_MS)
  }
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
  if (!wait && (draws.size > 0 || barDraws.size > 0)) requestFrame()
}

/**
 * New levels arrived: the bars take them at once, so the display's next frame
 * shows a jump. On a slow computer a frame lasts 50 ms, and a draw that waits
 * for one, or for a timer, comes a frame or two late.
 */
export function showNewLevels(): void {
  lastWake = performance.now()
  drawBars(lastWake)
  goOn(lastWake)
}

/** Draws on every frame the display shows; returns the unsubscribe. */
export function addMeterDraw(draw: Draw): () => void {
  return addDraw(draws, draw)
}

/** Draws when new levels arrive and when bars are due (BAR_WAIT_MS); returns the unsubscribe. */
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
