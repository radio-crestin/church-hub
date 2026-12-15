import { prefersReducedMotion } from './prefersReducedMotion'
import { SCROLL_SPRING_OMEGA, stepScrollSpring } from './stepScrollSpring'

/** A scrollTop, or a function that measures it again on every frame. */
export type ScrollTarget = number | (() => number)

interface ScrollAnimation {
  resolveTarget: () => number
  goal: number
  position: number
  velocity: number
  /** scrollTop as read back after our last write. */
  written: number
  lastFrameAt: number | null
  frame: number
  removeInputListeners: () => void
}

/** Beyond this, the far part of a jump is skipped rather than raced through. */
const MAX_ANIMATED_VIEWPORTS = 1.5
/** Starting speed is capped at this distance's worth, so long jumps don't blur. */
const MAX_KICK_VIEWPORTS = 0.5
const SETTLED_DISTANCE_PX = 0.5
const SETTLED_VELOCITY_PX_S = 20
const RETARGET_THRESHOLD_PX = 1
const MAX_FRAME_SECONDS = 0.1
const USER_INPUT_EVENTS = ['wheel', 'touchstart', 'pointerdown'] as const

const animations = new WeakMap<HTMLElement, ScrollAnimation>()

function clampToScroller(scroller: HTMLElement, top: number) {
  const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
  return Math.min(Math.max(0, top), max)
}

/** Stops the scroller's animation where it is. */
function cancelSmoothScroll(scroller: HTMLElement) {
  const animation = animations.get(scroller)
  if (!animation) return
  cancelAnimationFrame(animation.frame)
  animation.removeInputListeners()
  animations.delete(scroller)
}

function listenForUserInput(scroller: HTMLElement) {
  const cancel = () => cancelSmoothScroll(scroller)
  for (const type of USER_INPUT_EVENTS) {
    scroller.addEventListener(type, cancel, { passive: true })
  }
  return () => {
    for (const type of USER_INPUT_EVENTS) {
      scroller.removeEventListener(type, cancel)
    }
  }
}

/**
 * Starting speed toward `goal`: the speed of a pure ease-out over the
 * distance, capped at half a viewport's worth. Never slows a scroll that is
 * already moving faster the same way.
 */
function kickVelocity(
  scroller: HTMLElement,
  animation: ScrollAnimation,
  goal: number,
) {
  const distance = goal - animation.position
  const maxKick = scroller.clientHeight * MAX_KICK_VIEWPORTS
  const kick =
    Math.sign(distance) *
    SCROLL_SPRING_OMEGA *
    Math.min(Math.abs(distance), maxKick)
  const sameWayFaster =
    Math.sign(animation.velocity) === Math.sign(kick) &&
    Math.abs(animation.velocity) > Math.abs(kick)
  return sameWayFaster ? animation.velocity : kick
}

function runFrame(
  scroller: HTMLElement,
  animation: ScrollAnimation,
  now: number,
) {
  if (animations.get(scroller) !== animation) return
  // Reads first, one write last: no layout thrash.
  const actual = scroller.scrollTop
  // Something else moved the list (scroll anchoring, a virtualizer correcting
  // its estimates): continue from where it really is.
  if (Math.abs(actual - animation.written) > 1) animation.position = actual
  const goal = clampToScroller(scroller, animation.resolveTarget())
  const maxAnimated = scroller.clientHeight * MAX_ANIMATED_VIEWPORTS
  if (Math.abs(goal - animation.position) > maxAnimated) {
    animation.position =
      goal - Math.sign(goal - animation.position) * maxAnimated
  }
  const dt =
    animation.lastFrameAt === null
      ? 1 / 60
      : Math.min(
          Math.max(0, now - animation.lastFrameAt) / 1000,
          MAX_FRAME_SECONDS,
        )
  animation.lastFrameAt = now

  const next = stepScrollSpring(
    animation.position,
    animation.velocity,
    goal,
    dt,
  )
  const settled =
    Math.abs(next.position - goal) < SETTLED_DISTANCE_PX &&
    Math.abs(next.velocity) < SETTLED_VELOCITY_PX_S
  animation.goal = goal
  animation.position = settled ? goal : next.position
  animation.velocity = next.velocity
  scroller.scrollTop = animation.position
  animation.written = scroller.scrollTop

  if (settled) {
    cancelSmoothScroll(scroller)
    return
  }
  animation.frame = requestAnimationFrame((time) =>
    runFrame(scroller, animation, time),
  )
}

/**
 * Scrolls `scroller` to `target` with a calm, critically damped ease-out.
 *
 * - A call while it is already moving retargets it without a stutter: the
 *   position and speed carry over. A repeated call for the same place just
 *   keeps going, so callers may re-assert their target as layout settles.
 * - A function target is measured again every frame, so rows that resize or
 *   load mid-scroll are still landed on exactly.
 * - The reader's wheel, touch or pointer stops it; their scrolling stays native.
 * - Reduced motion: it jumps straight there.
 */
export function smoothScrollTo(scroller: HTMLElement, target: ScrollTarget) {
  const resolveTarget = typeof target === 'number' ? () => target : target
  if (prefersReducedMotion()) {
    cancelSmoothScroll(scroller)
    scroller.scrollTop = clampToScroller(scroller, resolveTarget())
    return
  }

  const goal = clampToScroller(scroller, resolveTarget())
  const running = animations.get(scroller)
  if (running) {
    running.resolveTarget = resolveTarget
    if (Math.abs(goal - running.goal) > RETARGET_THRESHOLD_PX) {
      running.velocity = kickVelocity(scroller, running, goal)
      running.goal = goal
    }
    return
  }

  const position = scroller.scrollTop
  if (Math.abs(goal - position) < SETTLED_DISTANCE_PX) return
  const animation: ScrollAnimation = {
    resolveTarget,
    goal,
    position,
    velocity: 0,
    written: position,
    lastFrameAt: null,
    frame: 0,
    removeInputListeners: listenForUserInput(scroller),
  }
  animation.velocity = kickVelocity(scroller, animation, goal)
  animations.set(scroller, animation)
  animation.frame = requestAnimationFrame((time) =>
    runFrame(scroller, animation, time),
  )
}
