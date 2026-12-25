import type { ShrinkImageAnswer } from './shrinkImage.worker'

/** After this the image is taken as one that can't be shrunk. */
const TIMEOUT_MS = 15_000

/**
 * A small copy of an image (an animated GIF's first frame), loaded, decoded
 * and shrunk away from the page: a 10 MB photo would hold it for 150 ms, and
 * its memory stay until the next collection. Each image has its own worker,
 * so all of that goes when it is done.
 */
export async function shrinkImage(src: string): Promise<Blob> {
  const worker = new Worker(
    new URL('./shrinkImage.worker.ts', import.meta.url),
    { type: 'module', name: 'shrink-image' },
  )
  try {
    const answer = await new Promise<ShrinkImageAnswer>((resolve, reject) => {
      setTimeout(() => reject(new Error('Timed out')), TIMEOUT_MS)
      worker.onmessage = (event) => resolve(event.data)
      worker.onerror = (event) =>
        reject(new Error(event.message || 'The image worker did not start'))
      worker.postMessage(new URL(src, window.location.href).href)
    })
    if ('error' in answer) throw new Error(answer.error)
    return answer.file
  } finally {
    worker.terminate()
  }
}
