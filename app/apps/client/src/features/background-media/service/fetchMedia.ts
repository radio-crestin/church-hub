import { apiFetch } from '~/utils/apiFetch'
import { getAuthHeaders } from '~/utils/getAuthHeaders'
import { MediaProblemError, mediaProblemOf } from './MediaProblemError'
import { readMediaParts } from './readMediaParts'
import { readsBetterInParts } from './readsBetterInParts'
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
  const { response, body } = await openMedia(url, { signal })
  const size = Number(response.headers.get('Content-Length'))
  if (size > MAX_BYTES) {
    void body.cancel()
    throw new MediaProblemError('too_large', `${size} bytes`)
  }
  const type = response.headers.get('Content-Type') ?? ''
  const onRead = countProgress(size, onProgress)
  if (readsBetterInParts(size)) {
    void body.cancel()
    const readPart = async (range: string, stop: AbortSignal) => {
      const part = await openMedia(url, { signal: stop, range })
      return readAll(part.body, { signal: stop, onRead })
    }
    return new Blob(await readMediaParts(size, readPart, signal), { type })
  }
  return new Blob(await readAll(body, { signal, onRead }), { type })
}

async function openMedia(
  url: string,
  { signal, range }: { signal: AbortSignal; range?: string },
) {
  const response = await apiFetch(resolveMediaUrl(url), {
    credentials: 'include',
    headers: {
      ...(url.startsWith('/') ? getAuthHeaders() : {}),
      ...(range ? { Range: range } : {}),
    },
    signal,
  }).catch((error: unknown) => {
    throw new MediaProblemError('offline', String(error))
  })
  const { body } = response
  if (!response.ok || !body || (range && response.status !== 206)) {
    void body?.cancel()
    throw new MediaProblemError(
      mediaProblemOf(response.status),
      `HTTP ${response.status}`,
    )
  }
  return { response, body }
}

/** Tells by whole percents: a large file comes in thousands of pieces. */
function countProgress(
  size: number,
  onProgress?: (fraction: number) => void,
): (bytes: number) => void {
  let read = 0
  let told = 0
  return (bytes) => {
    read += bytes
    if (size > 0 && read / size - told >= 0.01) {
      told = read / size
      onProgress?.(told)
    }
  }
}

async function readAll(
  body: ReadableStream<Uint8Array>,
  { signal, onRead }: { signal: AbortSignal; onRead: (bytes: number) => void },
): Promise<BlobPart[]> {
  const pieces: BlobPart[] = []
  const reader = body.getReader()
  const stop = () => void reader.cancel()
  signal.addEventListener('abort', stop)
  try {
    for (;;) {
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      if (done) return pieces
      pieces.push(value as BlobPart)
      onRead(value.length)
    }
  } catch (error) {
    throw new MediaProblemError('offline', String(error))
  } finally {
    signal.removeEventListener('abort', stop)
  }
}
