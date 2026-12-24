import { STILL_MAX_WIDTH } from './drawStill'

export type ShrinkImageAnswer = { bitmap: ImageBitmap } | { error: string }

/** Given an image's absolute URL, answers with a small copy of it. */
self.onmessage = async ({ data: src }: MessageEvent<string>) => {
  try {
    const response = await fetch(src, { credentials: 'include' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const bitmap = await createImageBitmap(await response.blob(), {
      resizeWidth: STILL_MAX_WIDTH,
      resizeQuality: 'high',
    })
    answer({ bitmap }, [bitmap])
  } catch (error) {
    answer({ error: String(error) })
  }
}

function answer(message: ShrinkImageAnswer, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer })
}
