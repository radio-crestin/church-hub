import { ANDROID_PACKAGE, APP_LINK_HOST, PLAY_STORE_URL } from './storeIds'

/**
 * The app's own scheme: unlike its verified https links, which Android
 * opens only on the paths the app lists (tauri.conf.json), it takes any
 * page; unverified, it takes no link from the browser either, and the
 * intent names the app's package, so no other app answers it.
 */
const APP_SCHEME = 'churchhub'

/**
 * The page at `url` in the Android app (an intent link): the same path,
 * query and hash on the hub, or the app's Play Store page when it isn't
 * installed. Android reads the intent from the last `#`, so the page's own
 * hash stays the page's.
 */
export function androidIntentUrl(url: URL): string {
  const page = `${url.pathname}${url.search}${url.hash}`
  const fallback = encodeURIComponent(PLAY_STORE_URL)
  return `intent://${APP_LINK_HOST}${page}#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`
}
