import { drawStill } from './drawStill'
import { STILL_FILE } from './stillFile'

export type ShrinkImageAnswer = { file: Blob } | { error: string }

/** Given an image's absolute URL, answers with a small copy of it. */
self.onmessage = async ({ data: src }: MessageEvent<string>) => {
  try {
    const response = await fetch(src, { credentials: 'include' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const photo = await createImageBitmap(await response.blob())
    const still = drawStill(
      new OffscreenCanvas(1, 1),
      photo,
      photo.width,
      photo.height,
    )
    answer({ file: await still.convertToBlob(STILL_FILE) })
  } catch (error) {
    answer({ error: String(error) })
  }
}

function answer(message: ShrinkImageAnswer) {
  self.postMessage(message)
}
