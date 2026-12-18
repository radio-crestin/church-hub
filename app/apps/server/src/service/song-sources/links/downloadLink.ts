import { DownloadError } from './DownloadError'
import { type LinkLimits, requestOnce, SONG_SOURCE_LIMITS } from './requestOnce'
import { requireLinkUrl } from './requireLinkUrl'

const MAX_REDIRECTS = 5

/**
 * Downloads a link's bytes. Redirects are followed by hand so every
 * hop is checked like the link itself: https, and connected only to a
 * public address (see requestOnce). Throws a DownloadError with the HTTP
 * status on failure.
 */
export async function downloadLink(
  link: string,
  limits: LinkLimits = SONG_SOURCE_LIMITS,
): Promise<Uint8Array> {
  let url = requireLinkUrl(link)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await requestOnce(url, limits)
    if (response.status >= 300 && response.status < 400 && response.location) {
      url = requireLinkUrl(new URL(response.location, url).toString())
      continue
    }
    if (response.status < 200 || response.status >= 300) {
      throw new DownloadError(response.status, url)
    }
    return response.body
  }
  throw new Error(`Too many redirects: ${link}`)
}
