import { APP_STORE_ID } from './storeIds'

/**
 * The content of Apple's `apple-itunes-app` meta for the page at `pageUrl`:
 * Safari's Smart App Banner, whose button opens that page in the app; null
 * without the app's App Store id. Its fields are comma-separated, so the
 * page's commas are escaped.
 */
export function smartAppBannerContent(
  appStoreId: string,
  pageUrl: string,
): string | null {
  if (!appStoreId) return null
  return `app-id=${appStoreId}, app-argument=${pageUrl.replaceAll(',', '%2C')}`
}

/** Asks Safari for its Smart App Banner on this page. */
export function showSmartAppBanner(): void {
  const content = smartAppBannerContent(APP_STORE_ID, window.location.href)
  if (!content) return
  const meta = document.createElement('meta')
  meta.name = 'apple-itunes-app'
  meta.content = content
  document.head.append(meta)
}
