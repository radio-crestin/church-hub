import type { ShrinkImageAnswer } from './shrinkImage.worker'

/**
 * A small copy of an image, loaded, decoded and shrunk away from the page: a
 * 10 MB photo costs it 150 ms and its memory stays until the next collection.
 * Each image has its own worker, so all of that goes when it is done.
 */
export async function shrinkImage(src: string): Promise<ImageBitmap> {
  const worker = new Worker(
    new URL('./shrinkImage.worker.ts', import.meta.url),
    { type: 'module', name: 'shrink-image' },
  )
  try {
    const answer = await new Promise<ShrinkImageAnswer>((resolve, reject) => {
      worker.onmessage = (event) => resolve(event.data)
      worker.onerror = (event) =>
        reject(new Error(event.message || 'The image worker did not start'))
      worker.postMessage(new URL(src, window.location.href).href)
    })
    if ('error' in answer) throw new Error(answer.error)
    return answer.bitmap
  } finally {
    worker.terminate()
  }
}
