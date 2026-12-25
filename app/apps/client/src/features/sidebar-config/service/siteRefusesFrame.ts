import { fetch as tauriFetch } from '@tauri-apps/plugin-http'

import { refusesFrame } from '../utils/refusesFrame'
import { isYouTubeUrl } from '../utils/transformEmbedUrl'

const DEADLINE_MS = 15_000

/**
 * Asks the site at `url`, through the phone app's HTTP client (a page can't
 * read another site's headers), whether it refuses to be shown in a frame.
 * Rejects when the site can't be reached.
 */
export async function siteRefusesFrame(url: string): Promise<boolean> {
  // Phones refuse unencrypted pages inside an app: Android's release build
  // shows "net::ERR_CLEARTEXT_NOT_PERMITTED" for any, the iPhone a blank
  // frame for all but the local network's.
  if (url.toLowerCase().startsWith('http:')) return true

  // YouTube's player plays only on a web page: in the iPhone app, whose page
  // has a scheme of its own (tauri:), it shows "Error 153".
  const onWebPage = window.location.protocol.startsWith('http')
  if (isYouTubeUrl(url) && !onWebPage) return true

  const response = await tauriFetch(url, {
    // Some sites answer an unknown program differently than the webview.
    headers: { 'User-Agent': navigator.userAgent },
    signal: AbortSignal.timeout(DEADLINE_MS),
  })
  void response.body?.cancel()
  return refusesFrame(response.headers, window.location.origin)
}
