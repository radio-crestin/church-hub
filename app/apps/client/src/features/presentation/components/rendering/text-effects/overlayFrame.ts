/** Turns a place on the page into one in the overlay (a preview is scaled). */
export interface OverlayFrame {
  left: number
  top: number
  scale: number
  fontSize: number
}

/** Reads the overlay's frame off the text it will lie over. */
export function overlayFrame(text: HTMLElement): OverlayFrame {
  const { left, top, width } = text.getBoundingClientRect()
  return {
    left,
    top,
    scale: width / text.offsetWidth || 1,
    fontSize: Number.parseFloat(text.style.fontSize),
  }
}
