/** Run inside the measured window: plain functions, nothing from outside them. */

export interface PageProbe {
  /** Main-thread tasks over 50 ms: when they began and how long they took. */
  longTasks: { at: number; ms: number }[]
  /** Each key press: from the key to the next frame painted, ms. */
  keys: number[]
}

declare global {
  interface Window {
    __probe: PageProbe
    /** Ends startFrames: the gaps between frames, ms. */
    __stopFrames: () => number[]
  }
}

export function installProbe() {
  const probe: PageProbe = { longTasks: [], keys: [] }
  window.__probe = probe
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      probe.longTasks.push({ at: entry.startTime, ms: entry.duration })
  }).observe({ type: 'longtask' })
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      if (entry.name === 'keydown') probe.keys.push(entry.duration)
  }).observe({
    type: 'event',
    durationThreshold: 16,
  } as PerformanceObserverInit)
}

/**
 * Goes to `path` as a click on the sidebar does and says when it was drawn:
 * the last change of the page's content before it stayed still for `quietMs`
 * (`contentMs`: when 95 % of its elements were there).
 */
export function openScreen({
  path,
  ready,
  quietMs,
  capMs,
}: {
  path: string
  ready: string | null
  quietMs: number
  capMs: number
}): Promise<{
  contentMs: number
  settledMs: number
  elements: number
  readyMs: number | null
}> {
  return new Promise((resolve) => {
    const from = performance.now()
    const samples: { at: number; elements: number }[] = []
    let lastChange = from
    let readyMs: number | null = null
    const look = () => {
      const now = performance.now()
      lastChange = now
      samples.push({ at: now, elements: document.querySelectorAll('*').length })
      if (ready && readyMs === null && document.querySelector(ready))
        readyMs = Math.round(now - from)
    }
    const observer = new MutationObserver(look)
    window.__TSR_ROUTER__?.history.push(path)
    observer.observe(document.body, { childList: true, subtree: true })
    const timer = setInterval(() => {
      const now = performance.now()
      const still = now - lastChange > quietMs && (!ready || readyMs !== null)
      if (!still && now - from < capMs) return
      clearInterval(timer)
      observer.disconnect()
      const elements = document.querySelectorAll('*').length
      const content = samples.find((s) => s.elements >= elements * 0.95)
      resolve({
        contentMs: Math.round((content?.at ?? from) - from),
        settledMs: Math.round(lastChange - from),
        elements,
        readyMs,
      })
    }, 50)
  })
}

/** The middle of the page's largest area that scrolls, null when none does. */
export function largestScroller(): {
  x: number
  y: number
  hidden: number
} | null {
  let best: { x: number; y: number; hidden: number; area: number } | null = null
  for (const element of document.querySelectorAll('main, main *, body')) {
    const hidden = element.scrollHeight - element.clientHeight
    if (hidden < 40) continue
    if (!/auto|scroll/.test(getComputedStyle(element).overflowY)) continue
    const box = element.getBoundingClientRect()
    const area = box.width * box.height
    if (area < 20_000 || (best && best.area >= area)) continue
    best = {
      x: box.x + box.width / 2,
      y: Math.min(box.y + box.height / 2, innerHeight - 10),
      hidden,
      area,
    }
  }
  return best
}

/** Counts frames until `window.__stopFrames()`, which gives their gaps in ms. */
export function startFrames() {
  const gaps: number[] = []
  let last = performance.now()
  let running = true
  const tick = (now: number) => {
    gaps.push(now - last)
    last = now
    if (running) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  window.__stopFrames = () => {
    running = false
    return gaps.slice(1)
  }
}

export function forgetLongTasks() {
  window.__probe.longTasks.length = 0
}

export const longestLongTask = () =>
  Math.round(Math.max(0, ...window.__probe.longTasks.map((task) => task.ms)))
