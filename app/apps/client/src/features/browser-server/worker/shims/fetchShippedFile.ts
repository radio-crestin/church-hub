import { BackgroundMediaError } from '../../../../../../server/src/service/background-media/BackgroundMediaError'

/**
 * A file the web app ships, read from its own origin, where nginx answers
 * byte ranges (WebKit plays a video only from them) and the browser's HTTP
 * cache keeps each file once shown. Throws BackgroundMediaError 404 when
 * the build doesn't have it.
 */
export async function fetchShippedFile(
  url: string,
  rangeHeader: string | null,
  headOnly: boolean,
): Promise<Response> {
  const response = await fetch(url, {
    method: headOnly ? 'HEAD' : 'GET',
    headers: rangeHeader ? { Range: rangeHeader } : {},
  })
  if (response.status === 404) {
    throw new BackgroundMediaError(404, 'Background media not found')
  }
  // A fetched answer's headers can't change; the route adds its own.
  return new Response(response.body, response)
}
