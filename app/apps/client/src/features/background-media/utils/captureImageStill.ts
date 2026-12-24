import { drawStill } from './drawStill'

/**
 * Loads an image once, decodes it off the page's thread, and keeps only a
 * small copy of it (an animated GIF's first frame).
 */
export async function captureImageStill(
  src: string,
): Promise<HTMLCanvasElement> {
  const image = new Image()
  image.decoding = 'async'
  image.src = src
  try {
    await image.decode()
    return drawStill(image, image.naturalWidth, image.naturalHeight)
  } finally {
    image.removeAttribute('src')
  }
}
