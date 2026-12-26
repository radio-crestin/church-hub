import type { EmbeddedFont } from './pageStyles'

/** The line the probe covers at the page's top, in CSS pixels, and each font's part of it. */
const PROBE_HEIGHT = 1
const CELL_WIDTH = 24
const GLYPH_SIZE = 40
/** How long a picture waits for its fonts, at most. */
const MAX_WAIT_MS = 2000

/**
 * A browser draws an SVG before the fonts in it are ready, leaving their
 * text out, and doesn't say so. So the page's first line of pixels shows a
 * letter in each font, cut through its middle: black where the font is ready.
 * eraseProbe then takes the line off the picture.
 */
export function fontProbe(fonts: EmbeddedFont[]): string {
  const cells = fonts.map(
    ({ family, weight, style, sample }, index) =>
      `<div style="all:initial;position:absolute;left:${index * CELL_WIDTH}px;top:0;width:${CELL_WIDTH}px;height:${PROBE_HEIGHT}px;overflow:hidden;background:#fff"><span style="all:initial;position:absolute;left:0;top:${-GLYPH_SIZE * 0.7}px;font:${style} ${weight} ${GLYPH_SIZE}px/1 '${family}';color:#000">${sample}</span></div>`,
  )
  return `<foreignObject x="0" y="0" width="100%" height="${PROBE_HEIGHT}"><div xmlns="http://www.w3.org/1999/xhtml" style="all:initial;display:block;position:relative">${cells.join('')}</div></foreignObject>`
}

const isDark = (pixels: Uint8ClampedArray, index: number) =>
  pixels[index * 4 + 3] > 0 && pixels[index * 4] < 160

/** Waits until every letter of the probe is drawn; false when a font isn't ready in time. */
export async function waitForFonts(
  image: HTMLImageElement,
  fontCount: number,
): Promise<boolean> {
  if (fontCount === 0) return true
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(fontCount * CELL_WIDTH, image.naturalWidth)
  canvas.height = PROBE_HEIGHT
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return true
  const isReady = () => {
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    const cells = Math.floor(canvas.width / CELL_WIDTH)
    return Array.from({ length: cells }, (_, cell) => cell * CELL_WIDTH).every(
      (left) =>
        Array.from({ length: CELL_WIDTH }, (_, x) => left + x).some((index) =>
          isDark(data, index),
        ),
    )
  }
  const deadline = performance.now() + MAX_WAIT_MS
  while (!isReady()) {
    if (performance.now() > deadline) return false
    await new Promise((resolve) => setTimeout(resolve, 16))
  }
  return true
}

/** Covers the probe with the line of pixels under it. */
export function eraseProbe(
  context: CanvasRenderingContext2D,
  fontCount: number,
  scale: number,
): void {
  const height = Math.ceil(PROBE_HEIGHT * scale)
  const width = Math.min(
    Math.ceil(fontCount * CELL_WIDTH * scale),
    context.canvas.width,
  )
  if (width === 0) return
  const line = context.getImageData(0, height, width, height)
  context.putImageData(line, 0, 0)
}
