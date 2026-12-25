import { apiFetch } from '~/utils/apiFetch'
import { getAuthHeaders } from '~/utils/getAuthHeaders'
import { MediaProblemError, mediaProblemOf } from './MediaProblemError'
import { resolveMediaUrl } from '../utils/resolveMediaUrl'

/** A phone keeps the whole file in memory while it shows it. */
const MAX_BYTES = 512 * 1024 * 1024

interface FetchMediaOptions {
  signal: AbortSignal
  /** How much has arrived, 0–1, when the PC says how large the file is. */
  onProgress?: (fraction: number) => void
}

/**
 * A stored media file, signed in and by the app's own way to the church PC
 * (apiFetch), for a page whose `<img>` and `<video>` can't load it from
 * there. Throws a MediaProblemError saying why it can't be had.
 */
export async function fetchMedia(
  url: string,
  { signal, onProgress }: FetchMediaOptions,
): Promise<Blob> {
  const response = await apiFetch(resolveMediaUrl(url), {
    credentials: 'include',
    headers: url.startsWith('/') ? getAuthHeaders() : {},
    signal,
  }).catch((error: unknown) => {
    throw new MediaProblemError('offline', String(error))
  })
  if (!response.ok || !response.body) {
    void response.body?.cancel()
    throw new MediaProblemError(
      mediaProblemOf(response.status),
      `HTTP ${response.status}`,
    )
  }
  const size = Number(response.headers.get('Content-Length'))
  if (size > MAX_BYTES) {
    void response.body.cancel()
    throw new MediaProblemError('too_large', `${size} bytes`)
  }
  const type = response.headers.get('Content-Type') ?? ''
  return new Blob(await readAll(response.body, size, { signal, onProgress }), {
    type,
  })
}

async function readAll(
  body: ReadableStream<Uint8Array>,
  size: number,
  { signal, onProgress }: FetchMediaOptions,
): Promise<BlobPart[]> {
  const parts: BlobPart[] = []
  const reader = body.getReader()
  const stop = () => void reader.cancel()
  signal.addEventListener('abort', stop)
  let read = 0
  let told = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      if (done) return parts
      parts.push(value as BlobPart)
      read += value.length
      // By whole percents: a large file comes in thousands of pieces.
      if (size > 0 && read / size - told >= 0.01) {
        told = read / size
        onProgress?.(told)
      }
    }
  } catch (error) {
    throw new MediaProblemError('offline', String(error))
  } finally {
    signal.removeEventListener('abort', stop)
  }
}
