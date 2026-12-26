import { drawStill } from './drawStill'
import { STILL_FILE } from './stillFile'
import { MediaProblemError } from '../service'

/** A small copy of a photo already here (the photo itself is let go). */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const photo = await createImageBitmap(file).catch((error: unknown) => {
    throw new MediaProblemError('broken', String(error))
  })
  const canvas = document.createElement('canvas')
  drawStill(canvas, photo, photo.width, photo.height)
  photo.close()
  return new Promise((resolve) => {
    canvas.toBlob(
      (small) => resolve(small ?? file),
      STILL_FILE.type,
      STILL_FILE.quality,
    )
  })
}
