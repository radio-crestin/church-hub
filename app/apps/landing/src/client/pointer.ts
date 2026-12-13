/**
 * The video tour's pointer, moved the way a hand moves a mouse: along a
 * slight arc, quick to leave and slow to land (a minimum-jerk reach), a
 * little past its target and back, and longer for a longer reach. Then it
 * presses. It rests at a point given as a share of the app's screen (--x,
 * --y) and travels there by a transform from where it was, so the motion
 * stays on the compositor and a resize never leaves it off its target.
 */
export interface Point {
  x: number
  y: number
}

const SAMPLES = 32
const SHORTEST_REACH_MS = 380
const LONGEST_REACH_MS = 850

/** How far along a reach is at time t: out fast, in slowly, just past the end before it. */
function reach(t: number, overshoot: number) {
  const minimumJerk = t ** 3 * (10 - 15 * t + 6 * t ** 2)
  // Peaks at 1 when t = 6/7, back to 0 at the end.
  const pastAndBack = (t ** 6 * (1 - t)) / 0.0567
  return minimumJerk + overshoot * pastAndBack
}

/** A longer reach takes longer, by the log of its distance (Fitts). */
function reachMs(distance: number) {
  const ms = 260 + 100 * Math.log2(1 + distance / 12)
  return Math.min(LONGEST_REACH_MS, Math.max(SHORTEST_REACH_MS, ms))
}

export const wait = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, ms))

export function createPointer(pointer: HTMLElement, screen: HTMLElement) {
  const ring = pointer.querySelector<HTMLElement>('.tour-click')
  let at: Point = {
    x: Number.parseFloat(pointer.style.getPropertyValue('--x')) / 100,
    y: Number.parseFloat(pointer.style.getPropertyValue('--y')) / 100,
  }
  let motion: Animation | undefined

  /** Puts it at the point, now. */
  function place(point: Point) {
    motion?.cancel()
    pointer.style.setProperty('--x', `${point.x * 100}%`)
    pointer.style.setProperty('--y', `${point.y * 100}%`)
    at = point
  }

  /** Moves it to the point; done once it is there. */
  function moveTo(target: Point): Promise<void> {
    const { width, height } = screen.getBoundingClientRect()
    // Where it starts, from the target, in pixels.
    const startX = (at.x - target.x) * width
    const startY = (at.y - target.y) * height
    const distance = Math.hypot(startX, startY)
    place(target)
    if (distance < 2) return Promise.resolve()
    // The arc bows upward, as a wrist turning on the desk draws it.
    const bow = startX < 0 ? 0.14 : -0.14
    const bendX = startX / 2 - startY * bow
    const bendY = startY / 2 + startX * bow
    const overshoot = Math.min(0.04, 8 / distance)
    const keyframes = Array.from({ length: SAMPLES + 1 }, (_, index) => {
      const s = reach(index / SAMPLES, overshoot)
      const fromStart = (1 - s) ** 2
      const fromBend = 2 * (1 - s) * s
      const x = fromStart * startX + fromBend * bendX
      const y = fromStart * startY + fromBend * bendY
      return { transform: `translate(${x}px, ${y}px)` }
    })
    motion = pointer.animate(keyframes, {
      duration: reachMs(distance),
      easing: 'linear',
    })
    return motion.finished.then(
      () => undefined,
      () => undefined,
    )
  }

  /** Presses: it dips, a ring spreads from its tip; done as the button gives. */
  function press(): Promise<void> {
    pointer.animate(
      [{ scale: 1 }, { scale: 0.85, offset: 0.35 }, { scale: 1 }],
      { duration: 240, easing: 'ease-out' },
    )
    ring?.animate(
      [
        { opacity: 0.9, scale: 0.4 },
        { opacity: 0, scale: 1.4 },
      ],
      { duration: 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )
    return wait(90)
  }

  return { place, moveTo, press }
}
