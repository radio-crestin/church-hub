import { fetchWithin } from '../fetchWithin'
import type { ReleaseSettings } from '../releaseSettings'

/** 512 MB at under 0.5 MB/s: a download slower than this starts again later. */
const TIMEOUT_MS = 20 * 60 * 1000

/** A release's file, as it arrives. Its address is made here: nothing GitHub answers names one. */
export async function downloadFile(
  { downloads, redirectsTo }: ReleaseSettings,
  tag: string,
  { name, size }: { name: string; size: number }
): Promise<ReadableStream<Uint8Array>> {
  const response = await fetchWithin(`${downloads}/${tag}/${name}`, {
    redirectsTo,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel()
    throw new Error(`${tag}/${name}: HTTP ${response.status}`)
  }
  const length = response.headers.get('Content-Length')
  if (length && Number(length) !== size) {
    await response.body.cancel()
    throw new Error(`${tag}/${name} is ${length} bytes instead of ${size}`)
  }
  return response.body
}
