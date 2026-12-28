/** A window with nothing to paint (covered, minimised) gets no frames. */
const NO_FRAME_MS = 250

/**
 * Runs `run` once what is rendered now is on screen: the frame's callback
 * runs before its paint, the task it queues after. Returns what cancels it.
 */
export function afterPaint(run: () => void): () => void {
  let timer = setTimeout(run, document.hidden ? 0 : NO_FRAME_MS)
  const frame = requestAnimationFrame(() => {
    clearTimeout(timer)
    timer = setTimeout(run)
  })
  return () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }
}
