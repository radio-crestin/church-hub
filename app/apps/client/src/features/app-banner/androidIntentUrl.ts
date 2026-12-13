import { ANDROID_PACKAGE, APP_LINK_HOST, PLAY_STORE_URL } from './storeIds'

/**
 * The page at `url` in the Android app (an intent link): the same path,
 * query and hash on the hub, or the app's Play Store page when it isn't
 * installed. Android reads the intent from the last `#`, so the page's own
 * hash (a join link's token) stays the page's.
 */
export function androidIntentUrl(url: URL): string {
  const page = `${url.pathname}${url.search}${url.hash}`
  const fallback = encodeURIComponent(PLAY_STORE_URL)
  return `intent://${APP_LINK_HOST}${page}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`
}
