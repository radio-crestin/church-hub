import type { Page } from '@playwright/test'

/** The width both pictures are brought to before they are compared. */
const COMPARED_WIDTH = 640
/** The preview's rounded corners, cut off both pictures: a share of its width. */
const EDGE = 0.012
/** How far a pixel may be off (0-255): a smaller letter's edges are softer. */
const PIXEL_TOLERANCE = 64

/** A picture (PNG) and the part of it to compare, to a fraction of a pixel. */
export interface Picture {
  png: Buffer
  area: { x: number; y: number; width: number; height: number }
}

export interface PictureDifference {
  /** The two pictures' width over height, which must be the same. */
  ratios: [number, number]
  /** Share of the pixels that differ (0-1) once both are the same size. */
  differing: number
  /** Both pictures and, in red, where they differ: one image, as a PNG. */
  sheet: Buffer
}

/**
 * Compares two pictures of the same slide taken at different sizes:
 * brings both to one small size, softened a little so a letter's edge drawn
 * at another scale doesn't count, and counts the pixels that differ. A line
 * broken elsewhere, a text a few pixels larger or a missing element is far
 * over what two drawings of the same slide leave. Runs in `page`, which must
 * have a page open; it draws nothing on it.
 */
export async function comparePictures(
  page: Page,
  first: Picture,
  second: Picture,
): Promise<PictureDifference> {
  const result = await page.evaluate(
    async ({ sources, width, edge, tolerance }) => {
      const images = await Promise.all(
        sources.map(async ({ png, area }) => {
          const image = new Image()
          image.src = `data:image/png;base64,${png}`
          await image.decode()
          // Drawn a whole number of times larger, so the fractions of a
          // pixel at the area's edges are cut off and not rounded.
          const zoom = Math.ceil((width * 2) / area.width)
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(area.width * zoom)
          canvas.height = Math.round(area.height * zoom)
          const context = canvas.getContext('2d') as CanvasRenderingContext2D
          context.imageSmoothingQuality = 'high'
          context.drawImage(
            image,
            -area.x * zoom,
            -area.y * zoom,
            image.naturalWidth * zoom,
            image.naturalHeight * zoom,
          )
          return canvas
        }),
      )
      const ratios = sources.map(({ area }) => area.width / area.height)
      const height = Math.round(width / ratios[0])

      // Halved until near the size wanted, so no pixel is skipped over.
      const shrink = (picture: HTMLCanvasElement) => {
        let source = picture
        let from = { width: picture.width, height: picture.height }
        for (;;) {
          const last = from.width < width * 2
          const to = last
            ? { width, height }
            : { width: from.width / 2, height: from.height / 2 }
          const canvas = document.createElement('canvas')
          canvas.width = to.width
          canvas.height = to.height
          const context = canvas.getContext('2d') as CanvasRenderingContext2D
          context.imageSmoothingQuality = 'high'
          context.drawImage(source, 0, 0, to.width, to.height)
          if (last) return canvas
          source = canvas
          from = to
        }
      }
      const soften = ({ data }: ImageData, x: number, y: number, c: number) => {
        let sum = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += data[((y + dy) * width + x + dx) * 4 + c]
          }
        }
        return sum / 9
      }
      const canvases = images.map(shrink)
      const [a, b] = canvases.map((canvas) =>
        (canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(
          0,
          0,
          width,
          height,
        ),
      )

      const sheet = document.createElement('canvas')
      sheet.width = width * 3
      sheet.height = height
      const context = sheet.getContext('2d') as CanvasRenderingContext2D
      context.drawImage(canvases[0], 0, 0)
      context.drawImage(canvases[1], width, 0)
      context.globalAlpha = 0.25
      context.drawImage(canvases[0], width * 2, 0)
      context.globalAlpha = 1
      context.fillStyle = 'red'

      const margin = Math.ceil(width * edge)
      let compared = 0
      let differing = 0
      for (let y = margin; y < height - margin; y++) {
        for (let x = margin; x < width - margin; x++) {
          compared++
          const off = [0, 1, 2].some(
            (c) =>
              Math.abs(soften(a, x, y, c) - soften(b, x, y, c)) > tolerance,
          )
          if (!off) continue
          differing++
          context.fillRect(width * 2 + x, y, 1, 1)
        }
      }
      return {
        ratios: ratios as [number, number],
        differing: differing / compared,
        sheet: sheet.toDataURL('image/png').split(',')[1],
      }
    },
    {
      sources: [first, second].map(({ png, area }) => ({
        png: png.toString('base64'),
        area,
      })),
      width: COMPARED_WIDTH,
      edge: EDGE,
      tolerance: PIXEL_TOLERANCE,
    },
  )
  return { ...result, sheet: Buffer.from(result.sheet, 'base64') }
}
