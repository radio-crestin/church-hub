import { createLogger } from '../../utils/logger'
import { keepCloudMediaCopy } from '../cloud-media/keepCloudMediaCopy'
import type { CloudMediaEntry } from '../cloud-media/types'

const logger = createLogger('background-media')

/** File names are content-unique, so cache forever. */
const CACHE_CONTROL = 'public, max-age=31536000, immutable'
const PASSED_HEADERS = ['Content-Length', 'Content-Range', 'ETag']

/**
 * A gallery file this server has no copy of, read from the church's bucket
 * and passed on from its own route (Range forwarded), so the bucket's
 * address, which holds the church's secret path, never reaches the reader.
 * On the PC the copy is kept as it passes (keepCloudMediaCopy). Neither
 * the answer nor the log names the bucket.
 */
export async function serveCloudMedia(
  id: string,
  cloud: CloudMediaEntry & { url: string },
  rangeHeader: string | null,
  headOnly: boolean,
): Promise<Response> {
  const upstream = await fetch(cloud.url, {
    method: headOnly ? 'HEAD' : 'GET',
    headers: rangeHeader ? { Range: rangeHeader } : {},
  }).catch(() => null)
  if (
    !upstream ||
    (upstream.status !== 200 &&
      upstream.status !== 206 &&
      upstream.status !== 416)
  ) {
    logger.warning(
      `${id} unavailable from the church's storage (${upstream?.status ?? 'offline'})`,
    )
    await upstream?.body?.cancel()
    return new Response(
      JSON.stringify({
        error: 'This file is not available now',
        code: 'media_unavailable',
      }),
      { status: 404, headers: { 'Content-Type': 'application/json' } },
    )
  }
  const headers = new Headers({
    'Content-Type': cloud.type,
    'Content-Disposition': 'inline',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
    'Cache-Control': upstream.status === 416 ? 'no-store' : CACHE_CONTROL,
  })
  for (const name of PASSED_HEADERS) {
    const value = upstream.headers.get(name)
    if (value) headers.set(name, value)
  }
  const body =
    headOnly || upstream.status === 416
      ? null
      : keepCloudMediaCopy(id, cloud, upstream.body, upstream.status === 200)
  return new Response(body, { status: upstream.status, headers })
}
