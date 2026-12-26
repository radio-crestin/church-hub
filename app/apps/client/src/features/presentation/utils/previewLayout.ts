interface Size {
  width: number
  height: number
}

/** How far two proportions may be apart and count as the same (rounding). */
const SAME_RATIO = 0.01

/**
 * The size a preview lays the screen out at, and how much the finished picture
 * is then shrunk to fit its box. Laying it out at the screen's own size is
 * what keeps the text's size and line breaks: fitted again in a small box,
 * they come out a little different. A box of other proportions than the
 * screen's is laid out in its own, as large as the screen goes in it.
 */
export function previewLayout(
  box: Size,
  screen: Size,
): Size & { scale: number } {
  const scaleX = box.width / screen.width
  const scaleY = box.height / screen.height
  if (Math.abs(scaleX / scaleY - 1) < SAME_RATIO) {
    return { width: screen.width, height: screen.height, scale: scaleX }
  }
  const scale = Math.min(scaleX, scaleY)
  return { width: box.width / scale, height: box.height / scale, scale }
}
