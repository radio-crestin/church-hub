import { DownloadError } from './DownloadError'
import {
  type LinkLimits,
  type LinkResponse,
  requestOnce,
  SONG_SOURCE_LIMITS,
} from './requestOnce'
import { requireLinkUrl } from './requireLinkUrl'

const MAX_REDIRECTS = 5

/**
 * One GET, asked once more on a connection of its own when its connection was
 * closed: a server closes the ones left idle, and on a busy computer the many
 * downloads of a song source wait for the library's other writes.
 */
async function request(url: URL, limits: LinkLimits): Promise<LinkResponse> {
  try {
    return await requestOnce(url, limits)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ECONNRESET') throw error
    return requestOnce(url, limits, { ownConnection: true })
  }
}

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
    const response = await request(url, limits)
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
