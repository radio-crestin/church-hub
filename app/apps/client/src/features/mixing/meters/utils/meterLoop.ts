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

/** A console's levels come as a few messages within 2 ms or so: they are drawn together, this long after the first. */
const NEW_LEVELS_MS = 4

const draws = new Set<Draw>()
const barDraws = new Set<Draw>()
let barsDrawn = 0
let wait = 0
let newLevels = 0
let frame = 0
let lastWake = 0

const mode = () =>
  (window as unknown as { meterMode?: string }).meterMode ?? 'sync'

function tick(now: number): void {
  frame = 0
  for (const draw of draws) draw(now)
  if (mode() === 'every' || now - barsDrawn > BAR_WAIT_MS) drawBars(now)
  goOn(now)
}

function drawBars(now: number): void {
  barsDrawn = now
  const w = window as unknown as { barTicks?: number }
  w.barTicks = (w.barTicks ?? 0) + 1
  for (const draw of barDraws) draw(now)
}

/** Asks for the next frame. With only bars, none until they are due, so the page rests. */
function goOn(now: number): void {
  if (now - lastWake >= SETTLE_MS) return
  if (draws.size > 0 || mode() === 'every') requestFrame()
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
 * New levels arrived: the bars take them at once, so the next frame shows a
 * jump. Waiting for the loop's turn showed it a frame or two later, 50 ms
 * each on a slow computer.
 */
export function showNewLevels(): void {
  if (mode() === 'every' || mode() === 'wait') return wakeMeterLoop()
  lastWake = performance.now()
  if (mode() === 'sync') {
    drawBars(lastWake)
    goOn(lastWake)
    return
  }
  if (newLevels) return
  newLevels = window.setTimeout(() => {
    newLevels = 0
    const now = performance.now()
    drawBars(now)
    goOn(now)
  }, NEW_LEVELS_MS)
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
