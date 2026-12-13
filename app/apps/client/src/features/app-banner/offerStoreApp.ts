import { whenContentShown } from '~/features/public-app/utils/whenContentShown'
import { isTauri } from '~/utils/isTauri'
import { createLogger } from '~/utils/logger'
import { isAppBannerDismissed } from './appBannerDismissal'
import { isAppLinkPath } from './appLinkPaths'
import { releaseBannerSpace, reserveBannerSpace } from './bannerSpace'
import { showSmartAppBanner } from './smartAppBanner'
import { storeOfDevice } from './storeOfDevice'

const logger = createLogger('app-banner')

/** A page that never marks its content gets the banner after this. */
const CONTENT_MAX_WAIT_MS = 10_000

/**
 * Offers the store app on a phone or tablet, on the pages it opens: Safari's
 * Smart App Banner on an iPhone or iPad, our banner on Android once the page
 * shows (its code loads then, on Android only; its space is kept from the
 * start, so the page never moves down for it). Never on a computer, inside
 * the app, or once closed.
 */
export function offerStoreApp(): void {
  if (!isAppLinkPath(window.location.pathname)) return
  const store = storeOfDevice({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    insideApp: isTauri(),
  })
  if (store === 'appStore') return showSmartAppBanner()
  if (store !== 'playStore' || isAppBannerDismissed()) return
  reserveBannerSpace()
  void whenContentShown(CONTENT_MAX_WAIT_MS)
    .then(() => import('./mountAndroidAppBanner'))
    .then(({ mountAndroidAppBanner }) => mountAndroidAppBanner())
    .catch((error) => {
      releaseBannerSpace()
      logger.warn('Could not show the app banner', error)
    })
}
