import { getBackendBaseUrl } from '../../backend'
import { getLocalOrigin } from '../../backup/oauth/config'

export type YouTubeAuthMode = 'redirect' | 'postMessage'

/**
 * The page that signs the church into YouTube, on Church Hub's backend (it
 * holds the Google client). `redirect` (the desktop app) comes back to
 * /auth/youtube/callback with the sign-in's `state`; `postMessage` (a browser
 * popup) posts the tokens to its opener, which sends the state with them.
 */
export function createYouTubeAuthUrl(
  mode: YouTubeAuthMode,
  state: string,
): string {
  const url = new URL('/auth/youtube', getBackendBaseUrl())
  // This server, on its own port: the backend sends Google's answer back here.
  const origin = getLocalOrigin()
  url.searchParams.set('origin', origin)
  url.searchParams.set('mode', mode)
  if (mode === 'redirect') {
    const returnUrl = new URL('/auth/youtube/callback', origin)
    returnUrl.searchParams.set('state', state)
    url.searchParams.set('returnUrl', returnUrl.toString())
  }
  return url.toString()
}
