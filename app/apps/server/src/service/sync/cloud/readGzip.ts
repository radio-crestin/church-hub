/**
 * A download is given up once no byte arrived for this long: a phone on a
 * slow link takes minutes over a large church's snapshot and keeps going,
 * a dead connection stops. Never a limit on the whole download.
 */
const STALLED_AFTER_MS = 30_000

/** The object isn't in the bucket (anymore): deleted, or the path moved. */
export class ObjectGoneError extends Error {}

/**
 * A gzipped JSON object of the church's bucket (a snapshot, a segment),
 * read and parsed as it streams in. Errors name the object's key, never the
 * read URL: its path holds the church's secret.
 */
export async function readGzip<T>(readUrl: string, key: string): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const stillArriving = () => {
    clearTimeout(timer)
    timer = setTimeout(
      () => controller.abort(new Error(`GET ${key} stalled`)),
      STALLED_AFTER_MS,
    )
  }
  stillArriving()
  try {
    const response = await fetch(`${readUrl}/${key}`, {
      signal: controller.signal,
    })
    if (response.status === 404 || response.status === 403) {
      throw new ObjectGoneError(`GET ${key}: ${response.status}`)
    }
    if (!response.ok) throw new Error(`GET ${key} failed: ${response.status}`)
    if (!response.body) throw new Error(`GET ${key} returned no body`)
    const watched = new TransformStream<
      Uint8Array<ArrayBuffer>,
      Uint8Array<ArrayBuffer>
    >({
      transform(chunk, stream) {
        stillArriving()
        stream.enqueue(chunk)
      },
    })
    const json = response.body
      .pipeThrough(
        watched as TransformStream<Uint8Array, Uint8Array<ArrayBuffer>>,
      )
      .pipeThrough(new DecompressionStream('gzip'))
    return (await new Response(json).json()) as T
  } finally {
    clearTimeout(timer)
  }
}
