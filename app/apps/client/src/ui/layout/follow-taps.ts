/**
 * How long after the finger lifts its click may still come: a browser that
 * waits for a second tap (to zoom) sends it 350 ms later.
 */
const CLICK_WAIT_MS = 500

interface Taps {
  /** From the finger going down until its click, or until none can come. */
  isTapping: () => boolean
  stop: () => void
}

/**
 * Follows the taps on the page, so nothing moves under a finger: a phone sends
 * the click only after it lifts, to whatever is there by then. `onDone` runs as
 * each tap ends: as its click is sent, its target settled.
 */
export function followTaps(onDone: () => void): Taps {
  let tapping = false
  let lifted: number | undefined

  const start = () => {
    window.clearTimeout(lifted)
    tapping = true
  }

  const end = () => {
    window.clearTimeout(lifted)
    if (!tapping) return
    tapping = false
    onDone()
  }

  // A long press or a disabled button gets no click.
  const lift = () => {
    window.clearTimeout(lifted)
    lifted = window.setTimeout(end, CLICK_WAIT_MS)
  }

  // On the window, before anything on the page can stop them.
  window.addEventListener('pointerdown', start, true)
  window.addEventListener('pointerup', lift, true)
  window.addEventListener('pointercancel', end, true)
  window.addEventListener('click', end, true)
  return {
    isTapping: () => tapping,
    stop: () => {
      window.clearTimeout(lifted)
      window.removeEventListener('pointerdown', start, true)
      window.removeEventListener('pointerup', lift, true)
      window.removeEventListener('pointercancel', end, true)
      window.removeEventListener('click', end, true)
    },
  }
}
